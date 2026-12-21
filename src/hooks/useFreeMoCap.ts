/**
 * useFreeMoCap Hook
 *
 * State management for multi-camera FreeMoCap processing, imports, and results.
 */

import { useState, useCallback, useEffect } from 'react';
import {
  freemocapApi,
  FreeMoCapHealth,
  FreeMoCapSession,
  MotionCaptureData,
  GaitMetrics3D,
  ProcessingOptions,
} from '../services/freemocapApi';
import { parseMotionFileInBrowser, isBackendImportRequired } from '../lib/freemocapImport';

interface UseFreeMoCapState {
  isProcessing: boolean;
  isAvailable: boolean | null;
  health: FreeMoCapHealth | null;
  error: string | null;
  session: FreeMoCapSession | null;
  results: MotionCaptureData | null;
  gaitMetrics: GaitMetrics3D | null;
  progress: number;
  stage: string;
}

interface UseFreeMoCapReturn extends UseFreeMoCapState {
  checkAvailability: () => Promise<boolean>;
  processRecording: (
    videoBlob: Blob,
    filename: string,
    options?: ProcessingOptions,
  ) => Promise<void>;
  processMultiCamera: (
    videos: Array<{ blob: Blob; filename: string }>,
    options?: ProcessingOptions,
  ) => Promise<void>;
  importOutputs: (files: File[]) => Promise<void>;
  loadResults: (sessionId: string) => Promise<void>;
  saveToPatient: (patientId: string, recordingDuration: number) => Promise<void>;
  reset: () => void;
}

export function useFreeMoCap(): UseFreeMoCapReturn {
  const [isProcessing, setIsProcessing] = useState(false);
  const [isAvailable, setIsAvailable] = useState<boolean | null>(null);
  const [health, setHealth] = useState<FreeMoCapHealth | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<FreeMoCapSession | null>(null);
  const [results, setResults] = useState<MotionCaptureData | null>(null);
  const [gaitMetrics, setGaitMetrics] = useState<GaitMetrics3D | null>(null);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState('Idle');

  const applyResults = useCallback((data: MotionCaptureData) => {
    setResults(data);
    if (data.metadata?.gait_metrics) {
      setGaitMetrics(data.metadata.gait_metrics);
    } else {
      setGaitMetrics(null);
    }
  }, []);

  const checkAvailability = useCallback(async (): Promise<boolean> => {
    try {
      const nextHealth = await freemocapApi.checkHealth();
      setHealth(nextHealth);
      const available = Boolean(nextHealth.freemocap_available || nextHealth.processor_ready);
      setIsAvailable(available);
      if (!available) {
        setError('FreeMoCap backend is running but no pose engine is available.');
      } else {
        setError(null);
      }
      return available;
    } catch {
      setHealth(null);
      setIsAvailable(false);
      return false;
    }
  }, []);

  const loadResultsInternal = useCallback(async (sessionId: string) => {
    const data = await freemocapApi.getResults(sessionId);
    applyResults(data);
  }, [applyResults]);

  const finishSession = useCallback(
    async (started: FreeMoCapSession) => {
      setSession(started);
      const completed = await freemocapApi.waitForSession(started.session_id, (status) => {
        setProgress(status.progress ?? 0);
        setStage(status.stage || status.status);
        setSession(status);
      });
      await loadResultsInternal(completed.session_id);
      setProgress(100);
      setStage('Complete');
    },
    [loadResultsInternal],
  );

  const processMultiCamera = useCallback(
    async (
      videos: Array<{ blob: Blob; filename: string }>,
      options: ProcessingOptions = {},
    ): Promise<void> => {
      setIsProcessing(true);
      setError(null);
      setProgress(0);
      setStage('Checking backend');
      setResults(null);
      setGaitMetrics(null);
      setSession(null);

      try {
        const available = await checkAvailability();
        if (!available) {
          throw new Error('FreeMoCap API is not available');
        }
        setStage('Uploading camera videos');
        const started = await freemocapApi.processMultiCamera(videos, options);
        await finishSession(started);
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'Processing failed';
        setError(errorMessage);
        throw err;
      } finally {
        setIsProcessing(false);
      }
    },
    [checkAvailability, finishSession],
  );

  const processRecording = useCallback(
    async (videoBlob: Blob, filename: string, options: ProcessingOptions = {}) => {
      await processMultiCamera([{ blob: videoBlob, filename }], options);
    },
    [processMultiCamera],
  );

  const importOutputs = useCallback(
    async (files: File[]): Promise<void> => {
      setIsProcessing(true);
      setError(null);
      setProgress(5);
      setStage('Importing skeletal data');
      setResults(null);
      setGaitMetrics(null);

      try {
        const needsBackend = files.some(isBackendImportRequired);
        if (!needsBackend && files.length === 1) {
          const data = await parseMotionFileInBrowser(files[0]);
          applyResults(data);
          setProgress(100);
          setStage('Import complete');
          return;
        }

        const available = await checkAvailability();
        if (!available) {
          throw new Error('NPY import requires the FreeMoCap backend to be running.');
        }
        const started = await freemocapApi.importOutputs(files);
        await finishSession(started);
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'Import failed';
        setError(errorMessage);
        throw err;
      } finally {
        setIsProcessing(false);
      }
    },
    [applyResults, checkAvailability, finishSession],
  );

  const loadResults = useCallback(async (sessionId: string): Promise<void> => {
    try {
      await loadResultsInternal(sessionId);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to load results';
      setError(errorMessage);
      throw err;
    }
  }, [loadResultsInternal]);

  const saveToPatient = useCallback(
    async (patientId: string, recordingDuration: number): Promise<void> => {
      if (!results) {
        throw new Error('No results to save');
      }
      await freemocapApi.saveToPatientRecord(patientId, results, recordingDuration);
    },
    [results],
  );

  const reset = useCallback((): void => {
    setIsProcessing(false);
    setError(null);
    setSession(null);
    setResults(null);
    setGaitMetrics(null);
    setProgress(0);
    setStage('Idle');
  }, []);

  useEffect(() => {
    checkAvailability();
  }, [checkAvailability]);

  return {
    isProcessing,
    isAvailable,
    health,
    error,
    session,
    results,
    gaitMetrics,
    progress,
    stage,
    checkAvailability,
    processRecording,
    processMultiCamera,
    importOutputs,
    loadResults,
    saveToPatient,
    reset,
  };
}
