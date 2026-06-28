/**
 * useFreeMoCap Hook
 *
 * React hook for interacting with the FreeMoCap motion capture system.
 * Provides state management for processing, results, and error handling.
 */

import { useState, useCallback, useEffect, useRef } from 'react';
import {
  freemocapApi,
  FreeMoCapSession,
  MotionCaptureData,
  GaitMetrics3D,
  ProcessingOptions,
} from '../services/freemocapApi';

interface UseFreeMoCapState {
  isProcessing: boolean;
  isAvailable: boolean | null;
  error: string | null;
  session: FreeMoCapSession | null;
  results: MotionCaptureData | null;
  gaitMetrics: GaitMetrics3D | null;
  progress: number;
}

interface UseFreeMoCapReturn extends UseFreeMoCapState {
  checkAvailability: () => Promise<boolean>;
  processRecording: (
    videoBlob: Blob,
    filename: string,
    options?: ProcessingOptions
  ) => Promise<void>;
  loadResults: (sessionId: string) => Promise<void>;
  saveToPatient: (patientId: string, recordingDuration: number) => Promise<void>;
  reset: () => void;
}

const POLLING_INTERVAL = 2000; // Check every 2 seconds
const MAX_POLLING_ATTEMPTS = 30; // Max 1 minute of polling

export function useFreeMoCap(): UseFreeMoCapReturn {
  // State
  const [isProcessing, setIsProcessing] = useState(false);
  const [isAvailable, setIsAvailable] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<FreeMoCapSession | null>(null);
  const [results, setResults] = useState<MotionCaptureData | null>(null);
  const [gaitMetrics, setGaitMetrics] = useState<GaitMetrics3D | null>(null);
  const [progress, setProgress] = useState(0);

  // Refs for polling
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pollingAttemptsRef = useRef(0);

  /**
   * Check if FreeMoCap API is available
   */
  const checkAvailability = useCallback(async (): Promise<boolean> => {
    try {
      const health = await freemocapApi.checkHealth();
      const available = health.freemocap_available;
      setIsAvailable(available);
      return available;
    } catch (err) {
      setIsAvailable(false);
      setError('FreeMoCap API is not running. Please start the backend server.');
      return false;
    }
  }, []);

  /**
   * Process a video recording
   */
  const processRecording = useCallback(
    async (
      videoBlob: Blob,
      filename: string,
      options: ProcessingOptions = {}
    ): Promise<void> => {
      setIsProcessing(true);
      setError(null);
      setProgress(0);
      setResults(null);
      setGaitMetrics(null);
      setSession(null);

      try {
        // Check availability first
        const available = await checkAvailability();
        if (!available) {
          throw new Error('FreeMoCap API is not available');
        }

        // Start processing
        const newSession = await freemocapApi.processVideo(videoBlob, filename, options);
        setSession(newSession);

        // Load results immediately (processing is synchronous in our API)
        await loadResults(newSession.session_id);
        setProgress(100);
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'Processing failed';
        setError(errorMessage);
        throw err;
      } finally {
        setIsProcessing(false);
      }
    },
    [checkAvailability]
  );

  /**
   * Load results for a session
   */
  const loadResults = useCallback(async (sessionId: string): Promise<void> => {
    try {
      const data = await freemocapApi.getResults(sessionId);
      setResults(data);

      if (data.metadata?.gait_metrics) {
        setGaitMetrics(data.metadata.gait_metrics);
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to load results';
      setError(errorMessage);
      throw err;
    }
  }, []);

  /**
   * Save results to patient record
   */
  const saveToPatient = useCallback(
    async (patientId: string, recordingDuration: number): Promise<void> => {
      if (!results) {
        throw new Error('No results to save');
      }

      try {
        await freemocapApi.saveToPatientRecord(patientId, results, recordingDuration);
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'Failed to save results';
        setError(errorMessage);
        throw err;
      }
    },
    [results]
  );

  /**
   * Reset all state
   */
  const reset = useCallback((): void => {
    setIsProcessing(false);
    setError(null);
    setSession(null);
    setResults(null);
    setGaitMetrics(null);
    setProgress(0);

    if (pollingRef.current) {
      clearInterval(pollingRef.current);
      pollingRef.current = null;
    }
    pollingAttemptsRef.current = 0;
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
      }
    };
  }, []);

  // Check availability on mount
  useEffect(() => {
    checkAvailability();
  }, [checkAvailability]);

  return {
    isProcessing,
    isAvailable,
    error,
    session,
    results,
    gaitMetrics,
    progress,
    checkAvailability,
    processRecording,
    loadResults,
    saveToPatient,
    reset,
  };
}