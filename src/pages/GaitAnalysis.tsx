import { useState } from 'react';
import { supabase } from '../lib/supabase';
import { Patient } from '../types';
import CameraRecorder from '../components/CameraRecorder';
import AnalysisResults from '../components/AnalysisResults';
import { analyzeGaitRecording } from '../utils/analysis';
import { AnalysisResults as AnalysisResultsType } from '../types';
import { Loader2 } from 'lucide-react';

interface GaitAnalysisProps {
  selectedPatient: Patient | null;
}

export default function GaitAnalysis({ selectedPatient }: GaitAnalysisProps) {
  const [analysisResults, setAnalysisResults] = useState<AnalysisResultsType | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);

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
  };

  const handleNewRecording = () => {
    setAnalysisResults(null);
    setRecordingDuration(0);
  };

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

  if (analysisResults) {
    return (
      <div className="space-y-6">
        <AnalysisResults results={analysisResults} duration={recordingDuration} type="gait" />
        <div className="flex justify-center">
          <button
            onClick={handleNewRecording}
            className="bg-blue-600 text-white px-8 py-3 rounded-xl font-semibold hover:bg-blue-700 transition-colors"
          >
            New Recording
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {selectedPatient && (
        <div className="bg-white rounded-xl shadow-lg p-6">
          <h3 className="text-xl font-semibold text-gray-900 mb-2">Patient: {selectedPatient.name}</h3>
          {selectedPatient.medical_record_number && (
            <p className="text-gray-600">MRN: {selectedPatient.medical_record_number}</p>
          )}
        </div>
      )}

      <CameraRecorder
        onRecordingComplete={handleRecordingComplete}
        positioningGuideType="full-body"
        autoStopDuration={10}
        allowContinueAfterAutoStop={true}
      />
    </div>
  );
}
