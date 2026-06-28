/**
 * FreeMoCap Processor Component
 *
 * UI component for processing video recordings with FreeMoCap.
 * Shows processing status, displays 3D results, and allows downloading data.
 */

import { useState, useEffect, lazy, Suspense } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle,
  Download,
  Loader2,
  RefreshCw,
  Save,
  Settings,
  Video,
  X,
  Box,
  BarChart3,
  Rotate3D
} from 'lucide-react';
import { useFreeMoCap } from '../hooks/useFreeMoCap';
import { Patient } from '../types';

// Lazy load the 3D viewer to avoid SSR issues
const Motion3DViewer = lazy(() => import('./Motion3DViewer'));

interface FreeMoCapProcessorProps {
  videoBlob: Blob | null;
  recordingDuration: number;
  selectedPatient: Patient | null;
  onComplete: () => void;
  onCancel: () => void;
}

export default function FreeMoCapProcessor({
  videoBlob,
  recordingDuration,
  selectedPatient,
  onComplete,
  onCancel,
}: FreeMoCapProcessorProps) {
  const {
    isProcessing,
    isAvailable,
    error,
    results,
    gaitMetrics,
    progress,
    processRecording,
    saveToPatient,
    reset,
  } = useFreeMoCap();

  const [useCalibration, setUseCalibration] = useState(false);
  const [extractMetrics, setExtractMetrics] = useState(true);
  const [savedToPatient, setSavedToPatient] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'3d' | 'metrics' | 'data'>('3d');
  const [glTFUrl, setGlTFUrl] = useState<string | null>(null);

  // Start processing when video blob is available
  useEffect(() => {
    if (videoBlob && !isProcessing && !results) {
      handleProcess();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoBlob]);

  const handleProcess = async () => {
    if (!videoBlob) return;

    try {
      setSaveError(null);
      await processRecording(videoBlob, 'gait_recording.webm', {
        useCalibration,
        extractGaitMetrics: extractMetrics,
      });
    } catch (err) {
      // Error is handled in hook
    }
  };

  const handleSaveToPatient = async () => {
    if (!selectedPatient) {
      setSaveError('No patient selected');
      return;
    }

    try {
      setSaveError(null);
      await saveToPatient(selectedPatient.id, recordingDuration);
      setSavedToPatient(true);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save');
    }
  };

  const handleDownload = (format: 'json' | 'gltf' = 'json') => {
    if (!results) return;

    if (format === 'gltf') {
      // Download glTF from API
      const url = `http://127.0.0.1:8765/api/v1/download/${results.session_id}?format=gltf`;
      window.open(url, '_blank');
    } else {
      // Download JSON
      const dataStr = JSON.stringify(results, null, 2);
      const dataBlob = new Blob([dataStr], { type: 'application/json' });
      const url = URL.createObjectURL(dataBlob);

      const link = document.createElement('a');
      link.href = url;
      link.download = `motion_capture_3d_${results.session_id}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      URL.revokeObjectURL(url);
    }
  };

  const handleReset = () => {
    reset();
    setSavedToPatient(false);
    setSaveError(null);
    setGlTFUrl(null);
    setActiveTab('3d');
  };

  // Loading state
  if (isAvailable === null) {
    return (
      <div className="flex items-center justify-center p-8">
        <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
        <span className="ml-2 text-gray-600">Checking FreeMoCap availability...</span>
      </div>
    );
  }

  // Not available state
  if (isAvailable === false) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-xl p-6">
        <div className="flex items-start space-x-3">
          <AlertCircle className="w-6 h-6 text-red-600 flex-shrink-0" />
          <div className="flex-1">
            <h3 className="text-lg font-semibold text-red-900">FreeMoCap Not Available</h3>
            <p className="text-red-700 mt-2">
              The FreeMoCap backend is not running. Please start it with:
            </p>
            <pre className="bg-red-100 p-3 rounded-lg mt-3 text-sm font-mono text-red-800">
              cd freemocap
              python -m freemocap.api
            </pre>
            <div className="flex space-x-3 mt-4">
              <button
                onClick={onCancel}
                className="bg-gray-600 text-white px-4 py-2 rounded-lg hover:bg-gray-700 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Processing state
  if (isProcessing) {
    return (
      <div className="bg-white rounded-xl shadow-lg p-8">
        <div className="text-center">
          <Loader2 className="w-16 h-16 text-blue-600 animate-spin mx-auto mb-4" />
          <h3 className="text-xl font-semibold text-gray-900">Processing 3D Motion Capture...</h3>
          <p className="text-gray-600 mt-2">Converting video to 3D skeletal data</p>

          <div className="mt-6">
            <div className="bg-gray-200 rounded-full h-2 overflow-hidden">
              <div
                className="bg-blue-600 h-full transition-all duration-500"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="text-sm text-gray-500 mt-2">{progress}% complete</p>
          </div>

          <div className="mt-6 flex justify-center">
            <button
              onClick={onCancel}
              className="text-gray-600 hover:text-gray-800 transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-xl p-6">
        <div className="flex items-start space-x-3">
          <AlertCircle className="w-6 h-6 text-red-600 flex-shrink-0" />
          <div className="flex-1">
            <h3 className="text-lg font-semibold text-red-900">Processing Failed</h3>
            <p className="text-red-700 mt-2">{error}</p>
            <div className="flex space-x-3 mt-4">
              <button
                onClick={handleReset}
                className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors flex items-center space-x-2"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Try Again</span>
              </button>
              <button
                onClick={onCancel}
                className="bg-gray-600 text-white px-4 py-2 rounded-lg hover:bg-gray-700 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Results state
  if (results) {
    return (
      <div className="bg-white rounded-xl shadow-lg p-6 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <CheckCircle className="w-8 h-8 text-green-600" />
            <div>
              <h3 className="text-xl font-semibold text-gray-900">3D Motion Capture Complete</h3>
              <p className="text-gray-600 text-sm">Session ID: {results.session_id.slice(0, 8)}...</p>
              <p className="text-xs text-blue-600">{results.camera_parameters?.estimated_from_single_camera ? 'Single camera 3D estimation' : 'Multi-camera calibrated'}</p>
            </div>
          </div>
          <button
            onClick={onComplete}
            className="text-gray-400 hover:text-gray-600"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-blue-50 rounded-lg p-4">
            <p className="text-sm text-blue-600 font-medium">Duration</p>
            <p className="text-2xl font-bold text-blue-900">{results.duration_seconds.toFixed(1)}s</p>
          </div>
          <div className="bg-green-50 rounded-lg p-4">
            <p className="text-sm text-green-600 font-medium">Frames</p>
            <p className="text-2xl font-bold text-green-900">{results.frame_count}</p>
          </div>
          <div className="bg-purple-50 rounded-lg p-4">
            <p className="text-sm text-purple-600 font-medium">FPS</p>
            <p className="text-2xl font-bold text-purple-900">{results.fps.toFixed(1)}</p>
          </div>
          <div className="bg-orange-50 rounded-lg p-4">
            <p className="text-sm text-orange-600 font-medium">3D Joints</p>
            <p className="text-2xl font-bold text-orange-900">{results.joint_names?.length || 33}</p>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex space-x-2 border-b">
          <button
            onClick={() => setActiveTab('3d')}
            className={`flex items-center space-x-2 px-4 py-3 font-medium transition-colors ${
              activeTab === '3d'
                ? 'text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-600 hover:text-gray-800'
            }`}
          >
            <Box className="w-4 h-4" />
            <span>3D Visualization</span>
          </button>
          <button
            onClick={() => setActiveTab('metrics')}
            className={`flex items-center space-x-2 px-4 py-3 font-medium transition-colors ${
              activeTab === 'metrics'
                ? 'text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-600 hover:text-gray-800'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>Gait Metrics</span>
          </button>
          <button
            onClick={() => setActiveTab('data')}
            className={`flex items-center space-x-2 px-4 py-3 font-medium transition-colors ${
              activeTab === 'data'
                ? 'text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-600 hover:text-gray-800'
            }`}
          >
            <Rotate3D className="w-4 h-4" />
            <span>Data Export</span>
          </button>
        </div>

        {/* Tab Content */}
        <div className="min-h-[500px]">
          {activeTab === '3d' && (
            <Suspense fallback={
              <div className="flex items-center justify-center h-96">
                <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
                <span className="ml-2 text-gray-600">Loading 3D viewer...</span>
              </div>
            }>
              <Motion3DViewer
                motionData={results}
                width={760}
                height={500}
                autoPlay={true}
              />
            </Suspense>
          )}

          {activeTab === 'metrics' && gaitMetrics && (
            <div className="space-y-6">
              {/* Stride & Step Metrics */}
              <div>
                <h4 className="font-semibold text-gray-900 mb-3 flex items-center space-x-2">
                  <Activity className="w-5 h-5 text-blue-600" />
                  <span>Stride & Step Analysis</span>
                </h4>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="bg-gray-50 rounded-lg p-4">
                    <p className="text-xs text-gray-500 uppercase">Stride Length (L)</p>
                    <p className="text-xl font-bold text-gray-900">{gaitMetrics.stride_length?.left.toFixed(3) || 'N/A'} m</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-4">
                    <p className="text-xs text-gray-500 uppercase">Stride Length (R)</p>
                    <p className="text-xl font-bold text-gray-900">{gaitMetrics.stride_length?.right.toFixed(3) || 'N/A'} m</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-4">
                    <p className="text-xs text-gray-500 uppercase">Step Width</p>
                    <p className="text-xl font-bold text-gray-900">{gaitMetrics.step_width?.average.toFixed(3) || 'N/A'} m</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-4">
                    <p className="text-xs text-gray-500 uppercase">Cadence</p>
                    <p className="text-xl font-bold text-gray-900">{gaitMetrics.cadence?.spm.toFixed(0) || 'N/A'} SPM</p>
                  </div>
                </div>
              </div>

              {/* 3D Specific Metrics */}
              <div>
                <h4 className="font-semibold text-gray-900 mb-3">3D Movement Analysis</h4>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="bg-blue-50 rounded-lg p-4">
                    <p className="text-xs text-blue-600 uppercase">Lateral Sway</p>
                    <p className="text-xl font-bold text-blue-900">{gaitMetrics.sway?.lateral.toFixed(4) || 'N/A'} m</p>
                  </div>
                  <div className="bg-blue-50 rounded-lg p-4">
                    <p className="text-xs text-blue-600 uppercase">AP Sway</p>
                    <p className="text-xl font-bold text-blue-900">{gaitMetrics.sway?.anteroposterior.toFixed(4) || 'N/A'} m</p>
                  </div>
                  <div className="bg-green-50 rounded-lg p-4">
                    <p className="text-xs text-green-600 uppercase">Step Height (L)</p>
                    <p className="text-xl font-bold text-green-900">{gaitMetrics.step_height?.left?.max.toFixed(3) || 'N/A'} m</p>
                  </div>
                  <div className="bg-green-50 rounded-lg p-4">
                    <p className="text-xs text-green-600 uppercase">Foot Clearance</p>
                    <p className="text-xl font-bold text-green-900">{gaitMetrics.foot_clearance?.max.toFixed(3) || 'N/A'} m</p>
                  </div>
                </div>
              </div>

              {/* Joint Angles */}
              {gaitMetrics.joint_angles && (
                <div>
                  <h4 className="font-semibold text-gray-900 mb-3">Joint Angles (Average)</h4>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="bg-gray-50 rounded-lg p-4">
                      <p className="text-xs text-gray-500 uppercase">Left Knee</p>
                      <p className="text-xl font-bold text-gray-900">
                        {(gaitMetrics.joint_angles.left_knee?.reduce((a, b) => a + b, 0) / (gaitMetrics.joint_angles.left_knee?.length || 1)).toFixed(1) || 'N/A'}°
                      </p>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-4">
                      <p className="text-xs text-gray-500 uppercase">Right Knee</p>
                      <p className="text-xl font-bold text-gray-900">
                        {(gaitMetrics.joint_angles.right_knee?.reduce((a, b) => a + b, 0) / (gaitMetrics.joint_angles.right_knee?.length || 1)).toFixed(1) || 'N/A'}°
                      </p>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-4">
                      <p className="text-xs text-gray-500 uppercase">Left Hip</p>
                      <p className="text-xl font-bold text-gray-900">
                        {(gaitMetrics.joint_angles.left_hip?.reduce((a, b) => a + b, 0) / (gaitMetrics.joint_angles.left_hip?.length || 1)).toFixed(1) || 'N/A'}°
                      </p>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-4">
                      <p className="text-xs text-gray-500 uppercase">Right Hip</p>
                      <p className="text-xl font-bold text-gray-900">
                        {(gaitMetrics.joint_angles.right_hip?.reduce((a, b) => a + b, 0) / (gaitMetrics.joint_angles.right_hip?.length || 1)).toFixed(1) || 'N/A'}°
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'data' && (
            <div className="space-y-4">
              <div className="bg-gray-50 rounded-lg p-6">
                <h4 className="font-semibold text-gray-900 mb-4">Export 3D Motion Data</h4>

                <div className="space-y-4">
                  <div className="flex items-start space-x-4">
                    <div className="bg-blue-100 p-3 rounded-lg">
                      <Download className="w-6 h-6 text-blue-600" />
                    </div>
                    <div className="flex-1">
                      <h5 className="font-medium text-gray-900">JSON Format</h5>
                      <p className="text-sm text-gray-600 mb-2">Complete 3D motion data with all frames and joint coordinates</p>
                      <button
                        onClick={() => handleDownload('json')}
                        className="bg-blue-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-blue-700 transition-colors text-sm"
                      >
                        Download JSON
                      </button>
                    </div>
                  </div>

                  <div className="flex items-start space-x-4">
                    <div className="bg-purple-100 p-3 rounded-lg">
                      <Box className="w-6 h-6 text-purple-600" />
                    </div>
                    <div className="flex-1">
                      <h5 className="font-medium text-gray-900">glTF Format</h5>
                      <p className="text-sm text-gray-600 mb-2">3D model format for use in Blender, Unity, or other 3D software</p>
                      <button
                        onClick={() => handleDownload('gltf')}
                        className="bg-purple-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-purple-700 transition-colors text-sm"
                      >
                        Download glTF
                      </button>
                    </div>
                  </div>
                </div>

                <div className="mt-6 p-4 bg-blue-50 rounded-lg">
                  <p className="text-sm text-blue-800">
                    <strong>Data Structure:</strong> Each frame contains X, Y, Z coordinates (in meters) for 33 body joints,
                    with confidence scores and temporal timestamps.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="border-t pt-4 flex flex-wrap gap-3">
          {selectedPatient && (
            <button
              onClick={handleSaveToPatient}
              disabled={savedToPatient}
              className={`flex items-center space-x-2 px-4 py-2 rounded-lg font-medium transition-colors ${
                savedToPatient
                  ? 'bg-green-100 text-green-700 cursor-default'
                  : 'bg-blue-600 text-white hover:bg-blue-700'
              }`}
            >
              <Save className="w-4 h-4" />
              <span>{savedToPatient ? 'Saved to Patient' : 'Save to Patient Record'}</span>
            </button>
          )}

          <button
            onClick={handleReset}
            className="flex items-center space-x-2 bg-gray-100 text-gray-700 px-4 py-2 rounded-lg font-medium hover:bg-gray-200 transition-colors"
          >
            <Video className="w-4 h-4" />
            <span>Process Another</span>
          </button>

          <button
            onClick={onComplete}
            className="flex items-center space-x-2 bg-green-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-green-700 transition-colors"
          >
            <CheckCircle className="w-4 h-4" />
            <span>Done</span>
          </button>
        </div>

        {/* Error/Success Messages */}
        {saveError && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-center space-x-2">
            <AlertCircle className="w-5 h-5 text-red-600" />
            <span className="text-red-700 text-sm">{saveError}</span>
          </div>
        )}
      </div>
    );
  }

  // Initial state (options)
  return (
    <div className="bg-white rounded-xl shadow-lg p-6">
      <div className="flex items-center space-x-3 mb-4">
        <Settings className="w-6 h-6 text-blue-600" />
        <h3 className="text-lg font-semibold text-gray-900">FreeMoCap 3D Processing Options</h3>
      </div>

      <div className="space-y-4">
        <div className="flex items-center space-x-3">
          <input
            type="checkbox"
            id="useCalibration"
            checked={useCalibration}
            onChange={(e) => setUseCalibration(e.target.checked)}
            className="w-5 h-5 text-blue-600 rounded focus:ring-blue-500"
          />
          <label htmlFor="useCalibration" className="text-gray-700">
            Use camera calibration (enables more accurate 3D reconstruction)
          </label>
        </div>

        <div className="flex items-center space-x-3">
          <input
            type="checkbox"
            id="extractMetrics"
            checked={extractMetrics}
            onChange={(e) => setExtractMetrics(e.target.checked)}
            className="w-5 h-5 text-blue-600 rounded focus:ring-blue-500"
          />
          <label htmlFor="extractMetrics" className="text-gray-700">
            Extract 3D gait analysis metrics (stride, sway, joint angles)
          </label>
        </div>
      </div>

      <div className="flex space-x-3 mt-6">
        <button
          onClick={onCancel}
          className="flex-1 bg-gray-100 text-gray-700 px-4 py-2 rounded-lg font-medium hover:bg-gray-200 transition-colors"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
