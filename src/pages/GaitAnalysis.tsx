import { useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { Patient } from '../types';
import CameraRecorder from '../components/CameraRecorder';
import AnalysisResults from '../components/AnalysisResults';
import Motion3DViewer from '../components/Motion3DViewer';
import SessionSelector from '../components/SessionSelector';
import GaitMetricsSummary from '../components/GaitMetricsSummary';
import { analyzeGaitRecording } from '../utils/analysis';
import { AnalysisResults as AnalysisResultsType } from '../types';
import { generateGaitMotion, parseMotionDataFile } from '../utils/sampleMotionData';
import { MotionCaptureResult, GaitMetrics3D } from '../services/mediapipeProcessor';
import { AnalysisRecord, localStorage } from '../services/localStorage';
import { generatePDFReport } from '../utils/pdfReport';
import { Loader2, Upload, Play, Camera, History, AlertCircle, FileDown } from 'lucide-react';

interface GaitAnalysisProps {
  selectedPatient: Patient | null;
}

export default function GaitAnalysis({ selectedPatient }: GaitAnalysisProps) {
  const [analysisResults, setAnalysisResults] = useState<AnalysisResultsType | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [motionData, setMotionData] = useState<MotionCaptureResult | null>(null);
  const [gaitMetrics, setGaitMetrics] = useState<GaitMetrics3D | null>(null);
  const [isLoadingSample, setIsLoadingSample] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isLoadingSession, setIsLoadingSession] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<'record' | 'sessions' | 'results' | '3d'>('record');
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);

  const handleRecordingComplete = async (duration: number, blob: Blob) => {
    setIsAnalyzing(true);
    setRecordingDuration(duration);

    await new Promise(resolve => setTimeout(resolve, 2000));

    const results = analyzeGaitRecording(duration);

    if (selectedPatient) {
      try {
        const { error } = await supabase.from('gait_analyses').insert({
          patient_id: selectedPatient.id,
          recording_duration: duration,
          analysis_results: results,
        });

        if (error) throw error;
      } catch (err) {
        console.error('Error saving analysis:', err);
      }
    }

    setAnalysisResults(results);
    setIsAnalyzing(false);
    setActiveView('results');
  };

  const handleNewRecording = () => {
    setAnalysisResults(null);
    setRecordingDuration(0);
    setMotionData(null);
    setGaitMetrics(null);
    setSelectedSessionId(null);
    setSessionError(null);
    setActiveView('record');
  };

  const handleLoadSampleData = useCallback(async () => {
    setIsLoadingSample(true);
    setSessionError(null);
    setActiveView('3d');
    
    await new Promise(resolve => setTimeout(resolve, 500));
    
    const sampleData = generateGaitMotion(5, 30, {
      baseHeight: 0.5,
      strideAmplitude: 0.18,
      cadence: 1.4,
      swayAmplitude: 0.03,
      armSwing: 0.12,
    });

    // Generate sample gait metrics
    const sampleMetrics: GaitMetrics3D = {
      strideLength: { left: 0.62, right: 0.67, average: 0.65 + Math.random() * 0.1, unit: 'm' },
      stepWidth: { average: 0.12 + Math.random() * 0.02, min: 0.09, max: 0.16, unit: 'm' },
      stepHeight: { average: 0.06, unit: 'm' },
      cadence: { spm: 95 + Math.random() * 20, estimatedSteps: Math.round(5 * 30 / 2) },
      gaitSpeed: { average: 1.1 + Math.random() * 0.3, unit: 'm/s' },
      jointAngles: { leftKnee: [], rightKnee: [], leftHip: [], rightHip: [] },
      sway: { lateral: 0.03, anteroposterior: 0.02, unit: 'm' },
      stepEvents: { left: [], right: [] },
      calibration: { pixelToMeterRatio: 1, referenceLength: 0.45, referenceType: 'tibia' },
    };
    
    setMotionData(sampleData);
    setGaitMetrics(sampleMetrics);
    setSelectedSessionId(null);
    setIsLoadingSample(false);
  }, []);

  const handleFileUpload = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setSessionError(null);
    setActiveView('3d');
    
    try {
      const data = await parseMotionDataFile(file);
      setMotionData(data);
      setSelectedSessionId(null);
    } catch (err) {
      console.error('Failed to parse motion data:', err);
      setSessionError('Failed to load motion data. Please ensure the file is valid JSON or CSV.');
      setActiveView('record');
    }
    
    setIsUploading(false);
  }, []);

  const handleSelectSession = useCallback(async (session: AnalysisRecord) => {
    setIsLoadingSession(true);
    setSessionError(null);
    setSelectedSessionId(session.id);
    setActiveView('3d');
    
    try {
      setMotionData(session.motionData);
      setGaitMetrics(session.gaitMetrics);
    } catch (err) {
      console.error('Failed to load session:', err);
      setSessionError('Failed to load session data. The session may be corrupted.');
    }
    
    setIsLoadingSession(false);
  }, []);

  const handleExportPDF = useCallback(async () => {
    if (!analysisResults && !gaitMetrics) return;

    try {
      await generatePDFReport({
        patientName: selectedPatient?.name,
        patientId: selectedPatient?.medical_record_number,
        sessionDate: new Date().toLocaleString(),
        duration: recordingDuration,
        type: 'gait',
        results: analysisResults || {},
        sessionId: motionData?.sessionId || selectedSessionId || undefined,
      });
    } catch (err) {
      console.error('Failed to generate PDF:', err);
      alert('Failed to generate PDF report. Please try again.');
    }
  }, [analysisResults, gaitMetrics, selectedPatient, recordingDuration, motionData, selectedSessionId]);

  if (isAnalyzing) {
    return (
      <div className="flex items-center justify-center min-h-[600px]">
        <div className="text-center">
          <Loader2 className="w-16 h-16 text-blue-600 animate-spin mx-auto mb-4" />
          <p className="text-xl font-semibold text-gray-900">Analyzing Gait Pattern...</p>
          <p className="text-gray-600 mt-2">Processing recording data</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Patient info */}
      {selectedPatient && (
        <div className="bg-white rounded-xl shadow-lg p-6">
          <h3 className="text-xl font-semibold text-gray-900 mb-2">Patient: {selectedPatient.name}</h3>
          {selectedPatient.medical_record_number && (
            <p className="text-gray-600">MRN: {selectedPatient.medical_record_number}</p>
          )}
        </div>
      )}

      {/* View tabs */}
      <div className="bg-white rounded-xl shadow-lg p-2">
        <div className="flex space-x-2">
          <button
            onClick={() => setActiveView('record')}
            className={`flex items-center gap-2 flex-1 px-4 py-2 rounded-lg font-medium transition-colors ${
              activeView === 'record'
                ? 'bg-blue-600 text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            <Camera className="w-4 h-4" />
            Record
          </button>
          <button
            onClick={() => setActiveView('sessions')}
            className={`flex items-center gap-2 flex-1 px-4 py-2 rounded-lg font-medium transition-colors ${
              activeView === 'sessions'
                ? 'bg-blue-600 text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            <History className="w-4 h-4" />
            Sessions
          </button>
          {motionData && (
            <button
              onClick={() => setActiveView('3d')}
              className={`flex items-center gap-2 flex-1 px-4 py-2 rounded-lg font-medium transition-colors ${
                activeView === '3d'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              <Play className="w-4 h-4" />
              3D View
            </button>
          )}
          {(analysisResults || gaitMetrics) && (
            <button
              onClick={() => setActiveView('results')}
              className={`flex items-center gap-2 flex-1 px-4 py-2 rounded-lg font-medium transition-colors ${
                activeView === 'results'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              Results
            </button>
          )}
        </div>
      </div>

      {/* Error message */}
      {sessionError && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-500 mt-0.5 flex-shrink-0" />
          <div>
            <p className="text-red-700 font-medium">Error Loading Session</p>
            <p className="text-red-600 text-sm mt-1">{sessionError}</p>
            <button
              onClick={() => setSessionError(null)}
              className="text-red-600 hover:text-red-700 text-sm font-medium mt-2"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Record view */}
      {activeView === 'record' && !analysisResults && (
        <div className="space-y-6">
          {/* Quick start */}
          <div className="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl p-6 border border-blue-100">
            <h3 className="text-lg font-semibold text-gray-900 mb-3">Quick Start</h3>
            <p className="text-gray-600 mb-4">
              Load sample motion data to test the 3D viewer, or upload your own motion data file.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                onClick={handleLoadSampleData}
                disabled={isLoadingSample}
                className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isLoadingSample ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Loading...
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    Load Sample Data
                  </>
                )}
              </button>
              <label className="flex items-center gap-2 bg-white border border-gray-300 text-gray-700 px-4 py-2 rounded-lg font-medium hover:bg-gray-50 transition-colors cursor-pointer">
                <Upload className="w-4 h-4" />
                Upload File
                <input
                  type="file"
                  accept=".json,.csv"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
            <p className="text-xs text-gray-500 mt-3">
              Supported formats: JSON (motion capture data), CSV (joint coordinates per frame)
            </p>
          </div>

          {/* Camera recorder */}
          <CameraRecorder
            onRecordingComplete={handleRecordingComplete}
            positioningGuideType="full-body"
            autoStopDuration={10}
            allowContinueAfterAutoStop={true}
          />
        </div>
      )}

      {/* Sessions view */}
      {activeView === 'sessions' && (
        <SessionSelector
          onSelectSession={handleSelectSession}
          selectedSessionId={selectedSessionId || undefined}
        />
      )}

      {/* 3D View */}
      {activeView === '3d' && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl shadow-lg p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">3D Motion Playback</h3>
            <Motion3DViewer
              motionData={motionData}
              width={800}
              height={500}
              autoPlay={true}
              isLoading={isLoadingSample || isUploading || isLoadingSession}
            />
            {motionData && !isLoadingSample && !isUploading && !isLoadingSession && (
              <div className="mt-4 flex gap-3">
                <button
                  onClick={handleLoadSampleData}
                  className="flex items-center gap-2 bg-gray-100 text-gray-700 px-4 py-2 rounded-lg font-medium hover:bg-gray-200 transition-colors"
                >
                  <Play className="w-4 h-4" />
                  New Sample
                </button>
                <label className="flex items-center gap-2 bg-gray-100 text-gray-700 px-4 py-2 rounded-lg font-medium hover:bg-gray-200 transition-colors cursor-pointer">
                  <Upload className="w-4 h-4" />
                  Upload File
                  <input
                    type="file"
                    accept=".json,.csv"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Gait Metrics Summary */}
          {gaitMetrics && (
            <GaitMetricsSummary
              metrics={gaitMetrics}
              duration={motionData?.durationSeconds || 5}
            />
          )}
        </div>
      )}

      {/* Results view */}
      {activeView === 'results' && (analysisResults || gaitMetrics) && (
        <div className="space-y-6">
          {/* Export button */}
          <div className="flex justify-end">
            <button
              onClick={handleExportPDF}
              className="flex items-center gap-2 bg-blue-600 text-white px-6 py-3 rounded-xl font-semibold hover:bg-blue-700 transition-colors"
            >
              <FileDown className="w-5 h-5" />
              Export PDF Report
            </button>
          </div>

          {/* Gait Metrics Summary */}
          {gaitMetrics && (
            <GaitMetricsSummary
              metrics={gaitMetrics}
              duration={recordingDuration}
            />
          )}

          {/* Analysis Results */}
          {analysisResults && (
            <AnalysisResults results={analysisResults} duration={recordingDuration} type="gait" />
          )}

          {/* Action buttons */}
          <div className="flex justify-center gap-3">
            <button
              onClick={handleNewRecording}
              className="bg-blue-600 text-white px-8 py-3 rounded-xl font-semibold hover:bg-blue-700 transition-colors"
            >
              New Recording
            </button>
            {motionData && (
              <button
                onClick={() => setActiveView('3d')}
                className="bg-gray-100 text-gray-700 px-8 py-3 rounded-xl font-semibold hover:bg-gray-200 transition-colors"
              >
                View 3D Motion
              </button>
            )}
          </div>
        </div>
      )}

      {/* Empty state for 3D view when no data */}
      {activeView === '3d' && !motionData && !isLoadingSample && !isUploading && !isLoadingSession && (
        <div className="bg-white rounded-xl shadow-lg p-8">
          <div className="text-center max-w-md mx-auto">
            <div className="w-20 h-20 rounded-full border-2 border-blue-200 bg-blue-50 flex items-center justify-center mx-auto mb-4">
              <Play className="w-10 h-10 text-blue-500" />
            </div>
            <h3 className="text-xl font-semibold text-gray-900 mb-2">No Motion Data</h3>
            <p className="text-gray-500 mb-6">
              Start by recording a new session, loading sample data, or selecting a previously recorded session.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <button
                onClick={() => setActiveView('record')}
                className="flex items-center justify-center gap-2 bg-blue-600 text-white px-6 py-3 rounded-xl font-semibold hover:bg-blue-700 transition-colors"
              >
                <Camera className="w-5 h-5" />
                Record Session
              </button>
              <button
                onClick={() => setActiveView('sessions')}
                className="flex items-center justify-center gap-2 bg-gray-100 text-gray-700 px-6 py-3 rounded-xl font-semibold hover:bg-gray-200 transition-colors"
              >
                <History className="w-5 h-5" />
                View Sessions
              </button>
              <button
                onClick={handleLoadSampleData}
                className="flex items-center justify-center gap-2 bg-gray-100 text-gray-700 px-6 py-3 rounded-xl font-semibold hover:bg-gray-200 transition-colors"
              >
                <Play className="w-5 h-5" />
                Load Sample
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}