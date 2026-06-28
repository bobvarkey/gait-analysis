import { useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { Patient } from '../types';
import CameraRecorder from '../components/CameraRecorder';
import AnalysisResults from '../components/AnalysisResults';
import Motion3DViewer from '../components/Motion3DViewer';
import { analyzeGaitRecording } from '../utils/analysis';
import { AnalysisResults as AnalysisResultsType } from '../types';
import { generateGaitMotion, parseMotionDataFile } from '../utils/sampleMotionData';
import { MotionCaptureResult } from '../services/mediapipeProcessor';
import { Loader2, Upload, Play, FileJson } from 'lucide-react';

interface GaitAnalysisProps {
  selectedPatient: Patient | null;
}

export default function GaitAnalysis({ selectedPatient }: GaitAnalysisProps) {
  const [analysisResults, setAnalysisResults] = useState<AnalysisResultsType | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [motionData, setMotionData] = useState<MotionCaptureResult | null>(null);
  const [isLoadingSample, setIsLoadingSample] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [activeView, setActiveView] = useState<'record' | 'results' | '3d'>('record');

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
    setActiveView('record');
  };

  const handleLoadSampleData = useCallback(async () => {
    setIsLoadingSample(true);
    setActiveView('3d');
    
    // Simulate loading delay for UX
    await new Promise(resolve => setTimeout(resolve, 500));
    
    const sampleData = generateGaitMotion(5, 30, {
      baseHeight: 0.5,
      strideAmplitude: 0.18,
      cadence: 1.4,
      swayAmplitude: 0.03,
      armSwing: 0.12,
    });
    
    setMotionData(sampleData);
    setIsLoadingSample(false);
  }, []);

  const handleFileUpload = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setActiveView('3d');
    
    try {
      const data = await parseMotionDataFile(file);
      setMotionData(data);
    } catch (err) {
      console.error('Failed to parse motion data:', err);
      alert('Failed to load motion data. Please ensure the file is valid JSON or CSV.');
      setActiveView('record');
    }
    
    setIsUploading(false);
  }, []);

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
      {motionData && (
        <div className="bg-white rounded-xl shadow-lg p-2">
          <div className="flex space-x-2">
            <button
              onClick={() => setActiveView('record')}
              className={`flex-1 px-4 py-2 rounded-lg font-medium transition-colors ${
                activeView === 'record'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              Record
            </button>
            <button
              onClick={() => setActiveView('3d')}
              className={`flex-1 px-4 py-2 rounded-lg font-medium transition-colors ${
                activeView === '3d'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              3D View
            </button>
            {analysisResults && (
              <button
                onClick={() => setActiveView('results')}
                className={`flex-1 px-4 py-2 rounded-lg font-medium transition-colors ${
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
      )}

      {/* Quick actions for testing */}
      {activeView === 'record' && !analysisResults && (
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
      )}

      {/* Recording view */}
      {activeView === 'record' && !analysisResults && (
        <CameraRecorder
          onRecordingComplete={handleRecordingComplete}
          positioningGuideType="full-body"
          autoStopDuration={10}
          allowContinueAfterAutoStop={true}
        />
      )}

      {/* 3D View */}
      {activeView === '3d' && (
        <div className="bg-white rounded-xl shadow-lg p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">3D Motion Playback</h3>
          <Motion3DViewer
            motionData={motionData}
            width={800}
            height={500}
            autoPlay={true}
            isLoading={isLoadingSample || isUploading}
          />
          {motionData && (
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
      )}

      {/* Results view */}
      {activeView === 'results' && analysisResults && (
        <div className="space-y-6">
          <AnalysisResults results={analysisResults} duration={recordingDuration} type="gait" />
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
    </div>
  );
}