/**
 * iPhone Recorder Component
 *
 * Optimized for iPhone with:
 * - MediaPipe JavaScript for real-time 3D processing
 * - Touch-friendly controls
 * - Local storage (no backend needed)
 * - iOS-specific optimizations
 */

import { useState, useRef, useEffect, useCallback } from 'react';
import { Camera, Square, Play, Pause, Save, User, Activity, RotateCcw } from 'lucide-react';
import { mediaPipeProcessor, MotionCaptureResult, GaitMetrics3D } from '../services/mediapipeProcessor';
import { localStorage, Patient } from '../services/localStorage';
import Motion3DViewer from './Motion3DViewer';

interface iPhoneRecorderProps {
  selectedPatient: Patient | null;
}

export default function iPhoneRecorder({ selectedPatient }: iPhoneRecorderProps) {
  // State
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [hasPermission, setHasPermission] = useState(false);
  const [result, setResult] = useState<MotionCaptureResult | null>(null);
  const [gaitMetrics, setGaitMetrics] = useState<GaitMetrics3D | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [activeTab, setActiveTab] = useState<'3d' | 'metrics'>('3d');

  // Refs
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Don't auto-request camera on iPhone - requires user gesture
  // Camera will be requested when user clicks "Allow Camera Access" button

  // Ensure video plays when stream is set
  useEffect(() => {
    if (hasPermission && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(err => {
        console.error('Video play error:', err);
      });
    }
  }, [hasPermission]);

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isRequesting, setIsRequesting] = useState(false);

  // Recording duration limits
  const MIN_RECORDING_TIME = 5;
  const MAX_RECORDING_TIME = 60;

  const requestCameraPermission = async () => {
    setIsRequesting(true);
    setCameraError(null);

    // Log debug info
    console.log('Requesting camera access...');
    console.log('User agent:', navigator.userAgent);
    console.log('Protocol:', window.location.protocol);
    console.log('mediaDevices available:', !!navigator.mediaDevices);
    console.log('getUserMedia available:', !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia));

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera API not available. Please use Safari on iPhone with HTTPS.');
      }

      let stream: MediaStream | null = null;
      let lastError: Error | null = null;

      // Try back camera first (use 'ideal' not 'exact' for better compatibility)
      try {
        console.log('Trying back camera...');
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 }
          },
          audio: false
        });
        console.log('Back camera success!');
      } catch (backErr) {
        console.log('Back camera failed:', backErr);
        lastError = backErr as Error;

        // Try any camera (front)
        try {
          console.log('Trying front camera...');
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: 'user' },
              width: { ideal: 1280 },
              height: { ideal: 720 }
            },
            audio: false
          });
          console.log('Front camera success!');
        } catch (frontErr) {
          console.log('Front camera failed:', frontErr);
          lastError = frontErr as Error;
        }
      }

      // Try any video as last resort
      if (!stream) {
        try {
          console.log('Trying any available camera...');
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false
          });
          console.log('Generic camera success!');
        } catch (genericErr) {
          console.log('All camera attempts failed');
          throw lastError || genericErr;
        }
      }

      if (videoRef.current && stream) {
        videoRef.current.srcObject = stream;
        streamRef.current = stream;
        setHasPermission(true);
        console.log('Camera permission granted and stream set');
      } else {
        throw new Error('Video element not available');
      }
    } catch (err) {
      console.error('Camera error:', err);
      const errorMsg = err instanceof Error ? err.message : 'Camera access denied';
      const userFriendlyMsg = errorMsg.includes('Permission denied') || errorMsg.includes('NotAllowed')
        ? 'Camera permission was denied. Please enable camera access in Safari Settings > Camera.'
        : errorMsg.includes('NotFound')
        ? 'No camera found on this device.'
        : errorMsg.includes('NotReadable')
        ? 'Camera is already in use by another app.'
        : errorMsg.includes('HTTPS')
        ? 'Camera requires HTTPS. Please use a secure connection.'
        : `Camera error: ${errorMsg}`;
      setCameraError(userFriendlyMsg);
      setHasPermission(false);
    } finally {
      setIsRequesting(false);
    }
  };

  const startRecording = async () => {
    if (!videoRef.current || !hasPermission) return;

    setIsRecording(true);
    setRecordingTime(0);
    setResult(null);
    setGaitMetrics(null);

    // Start timer with auto-stop at MAX_RECORDING_TIME
    timerRef.current = setInterval(() => {
      setRecordingTime(prev => {
        const newTime = prev + 1;
        if (newTime >= MAX_RECORDING_TIME) {
          // Auto-stop at max duration
          stopRecording();
        }
        return newTime;
      });
    }, 1000);

    // Start MediaPipe processing
    try {
      await mediaPipeProcessor.startCameraProcessing(
        videoRef.current,
        (frame) => {
          // Optional: Show live preview
          if (canvasRef.current) {
            mediaPipeProcessor.drawLandmarks(canvasRef.current, frame);
          }
        },
        (finalResult) => {
          // Processing complete
        }
      );
    } catch (err) {
      console.error('Failed to start processing:', err);
    }
  };

  const stopRecording = () => {
    // Validate minimum recording time
    if (recordingTime < MIN_RECORDING_TIME) {
      alert(`Please record for at least ${MIN_RECORDING_TIME} seconds. Current: ${recordingTime}s`);
      return;
    }

    // Stop timer
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    setIsRecording(false);
    setIsProcessing(true);

    // Stop MediaPipe and get results
    const finalResult = mediaPipeProcessor.stopProcessing();

    // Calculate gait metrics
    const metrics = mediaPipeProcessor.calculateGaitMetrics(finalResult);

    setResult(finalResult);
    setGaitMetrics(metrics);
    setIsProcessing(false);
    setShowPreview(true);
  };

  const saveRecording = async () => {
    if (!result || !selectedPatient) return;

    try {
      await localStorage.saveAnalysis(
        selectedPatient.id,
        result,
        gaitMetrics,
        recordingTime
      );
      alert('Analysis saved successfully!');
      resetRecording();
    } catch (err) {
      console.error('Failed to save:', err);
      alert('Failed to save analysis');
    }
  };

  const resetRecording = () => {
    setResult(null);
    setGaitMetrics(null);
    setShowPreview(false);
    setRecordingTime(0);
    setActiveTab('3d');
  };

  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Permission denied view - render video element hidden so ref is available
  if (!hasPermission) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] p-6 bg-gray-900 rounded-2xl">
        {/* Hidden video element so ref is available for camera setup */}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          webkit-playsinline="true"
          muted
          controls={false}
          className="hidden"
        />

        <Camera className="w-16 h-16 text-gray-400 mb-4" />
        <p className="text-white text-center mb-4">Camera access is required for motion capture</p>

        {cameraError && (
          <div className="bg-red-900/50 border border-red-500 rounded-lg p-3 mb-4 max-w-sm">
            <p className="text-red-200 text-sm text-center">
              <strong>Error:</strong> {cameraError}
            </p>
          </div>
        )}

        <button
          onClick={requestCameraPermission}
          disabled={isRequesting}
          className="bg-blue-600 text-white px-6 py-3 rounded-xl font-semibold disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
        >
          {isRequesting ? (
            <>
              <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              <span>Requesting access...</span>
            </>
          ) : (
            <span>Allow Camera Access</span>
          )}
        </button>

        <p className="text-gray-500 text-xs mt-4 text-center max-w-xs">
          Tip: On iPhone, you may need to tap the button above and then allow camera access in the permission popup.
        </p>
      </div>
    );
  }

  // Preview results
  if (showPreview && result) {
    return (
      <div className="bg-white rounded-2xl shadow-lg overflow-hidden">
        {/* Header */}
        <div className="bg-gray-900 text-white p-4 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <Activity className="w-6 h-6 text-blue-400" />
            <div>
              <p className="font-semibold">3D Motion Capture Complete</p>
              <p className="text-sm text-gray-400">{result.frameCount} frames • {recordingTime}s</p>
            </div>
          </div>
          <button
            onClick={resetRecording}
            className="text-gray-400 hover:text-white"
          >
            <RotateCcw className="w-6 h-6" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b">
          <button
            onClick={() => setActiveTab('3d')}
            className={`flex-1 py-3 text-center font-medium ${
              activeTab === '3d'
                ? 'text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-600'
            }`}
          >
            3D View
          </button>
          <button
            onClick={() => setActiveTab('metrics')}
            className={`flex-1 py-3 text-center font-medium ${
              activeTab === 'metrics'
                ? 'text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-600'
            }`}
          >
            Metrics
          </button>
        </div>

        {/* Content */}
        <div className="p-4">
          {activeTab === '3d' && (
            <div className="space-y-4">
              <div className="aspect-square bg-gray-900 rounded-xl overflow-hidden">
                <Motion3DViewer
                  motionData={result}
                  width={340}
                  height={340}
                  autoPlay={true}
                />
              </div>
              <p className="text-sm text-gray-600 text-center">
                Interactive 3D skeleton playback</p>
            </div>
          )}

          {activeTab === 'metrics' && gaitMetrics && (
            <div className="space-y-3">
              {/* Stride Length */}
              <div className="bg-blue-50 rounded-lg p-3">
                <p className="text-xs text-blue-600 uppercase">Stride Length</p>
                <p className="text-2xl font-bold text-blue-900">
                  {gaitMetrics.strideLength.average.toFixed(2)} <span className="text-sm font-normal">m</span>
                </p>
                <p className="text-xs text-blue-600 mt-1">
                  L: {gaitMetrics.strideLength.left.toFixed(2)}m | R: {gaitMetrics.strideLength.right.toFixed(2)}m
                </p>
              </div>

              {/* Gait Speed */}
              <div className="bg-indigo-50 rounded-lg p-3">
                <p className="text-xs text-indigo-600 uppercase">Gait Speed</p>
                <p className="text-2xl font-bold text-indigo-900">
                  {gaitMetrics.gaitSpeed.average.toFixed(2)} <span className="text-sm font-normal">m/s</span>
                </p>
              </div>

              {/* Cadence */}
              <div className="bg-teal-50 rounded-lg p-3">
                <p className="text-xs text-teal-600 uppercase">Cadence</p>
                <p className="text-2xl font-bold text-teal-900">
                  {gaitMetrics.cadence.spm.toFixed(0)} <span className="text-sm font-normal">spm</span>
                </p>
                <p className="text-xs text-teal-600 mt-1">
                  {gaitMetrics.cadence.estimatedSteps} steps detected
                </p>
              </div>

              {/* Step Width */}
              <div className="bg-cyan-50 rounded-lg p-3">
                <p className="text-xs text-cyan-600 uppercase">Step Width</p>
                <p className="text-2xl font-bold text-cyan-900">
                  {gaitMetrics.stepWidth.average.toFixed(3)} <span className="text-sm font-normal">m</span>
                </p>
                <p className="text-xs text-cyan-600 mt-1">
                  Min: {gaitMetrics.stepWidth.min.toFixed(3)}m | Max: {gaitMetrics.stepWidth.max.toFixed(3)}m
                </p>
              </div>

              {/* Step Height */}
              <div className="bg-orange-50 rounded-lg p-3">
                <p className="text-xs text-orange-600 uppercase">Step Height</p>
                <p className="text-2xl font-bold text-orange-900">
                  {gaitMetrics.stepHeight.average.toFixed(3)} <span className="text-sm font-normal">m</span>
                </p>
              </div>

              {/* Sway */}
              <div className="bg-green-50 rounded-lg p-3">
                <p className="text-xs text-green-600 uppercase">Body Sway</p>
                <p className="text-lg font-bold text-green-900">
                  Lat: {gaitMetrics.sway.lateral.toFixed(4)}m
                </p>
                <p className="text-lg font-bold text-green-900">
                  AP: {gaitMetrics.sway.anteroposterior.toFixed(4)}m
                </p>
              </div>

              {/* Joint Angles */}
              <div className="bg-purple-50 rounded-lg p-3">
                <p className="text-xs text-purple-600 uppercase">Joint Angles (Avg)</p>
                <div className="grid grid-cols-2 gap-2 mt-2">
                  <div>
                    <p className="text-xs text-purple-600">Left Knee</p>
                    <p className="text-xl font-bold text-purple-900">
                      {gaitMetrics.jointAngles.leftKnee.length > 0
                        ? (gaitMetrics.jointAngles.leftKnee.reduce((a, b) => a + b, 0) / gaitMetrics.jointAngles.leftKnee.length).toFixed(1)
                        : 'N/A'}°
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-purple-600">Right Knee</p>
                    <p className="text-xl font-bold text-purple-900">
                      {gaitMetrics.jointAngles.rightKnee.length > 0
                        ? (gaitMetrics.jointAngles.rightKnee.reduce((a, b) => a + b, 0) / gaitMetrics.jointAngles.rightKnee.length).toFixed(1)
                        : 'N/A'}°
                    </p>
                  </div>
                </div>
              </div>

              {/* Calibration Info */}
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-xs text-gray-600 uppercase">Calibration</p>
                <p className="text-sm text-gray-700 mt-1">
                  Reference: {gaitMetrics.calibration.referenceType} ({gaitMetrics.calibration.referenceLength}m)
                </p>
                <p className="text-sm text-gray-700">
                  Scale: {gaitMetrics.calibration.pixelToMeterRatio.toFixed(3)} m/px
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="p-4 border-t space-y-3">
          {selectedPatient ? (
            <button
              onClick={saveRecording}
              className="w-full bg-blue-600 text-white py-4 rounded-xl font-semibold flex items-center justify-center space-x-2"
            >
              <Save className="w-5 h-5" />
              <span>Save to {selectedPatient.name}</span>
            </button>
          ) : (
            <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4 text-center">
              <User className="w-6 h-6 text-yellow-600 mx-auto mb-2" />
              <p className="text-yellow-800 text-sm">Select a patient to save</p>
            </div>
          )}

          <button
            onClick={resetRecording}
            className="w-full bg-gray-100 text-gray-700 py-4 rounded-xl font-semibold"
          >
            Record New
          </button>
        </div>
      </div>
    );
  }

  // Recording view
  return (
    <div className="relative bg-black rounded-2xl overflow-hidden">
      {/* Video Preview */}
      <div className="relative aspect-[3/4]">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          webkit-playsinline="true"
          muted
          controls={false}
          className="absolute inset-0 w-full h-full object-cover"
          style={{ transform: 'scaleX(1)' }}
        />

        {/* Skeleton Overlay */}
        <canvas
          ref={canvasRef}
          width={640}
          height={720}
          className={`absolute inset-0 w-full h-full ${isRecording ? 'opacity-50' : 'opacity-0'}`}
        />

        {/* Positioning Frame - Professional body outline */}
        {!isRecording && (
          <div className="absolute inset-0 pointer-events-none">
            {/* Corner markers */}
            <div className="absolute top-4 left-4 w-8 h-8 border-l-4 border-t-4 border-white/80" />
            <div className="absolute top-4 right-4 w-8 h-8 border-r-4 border-t-4 border-white/80" />
            <div className="absolute bottom-4 left-4 w-8 h-8 border-l-4 border-b-4 border-white/80" />
            <div className="absolute bottom-4 right-4 w-8 h-8 border-r-4 border-b-4 border-white/80" />

            {/* Body outline guide */}
            <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2">
              {/* Head circle */}
              <div className="w-16 h-16 border-2 border-dashed border-white/60 rounded-full mx-auto mb-2" />
              {/* Shoulders */}
              <div className="w-32 h-0 border-t-2 border-dashed border-white/60 mx-auto" />
              {/* Body */}
              <div className="w-24 h-48 border-2 border-dashed border-white/60 rounded-lg mx-auto mt-2" />
              {/* Feet markers */}
              <div className="flex justify-between w-20 mx-auto mt-2">
                <div className="w-6 h-6 border-2 border-dashed border-white/60 rounded-full" />
                <div className="w-6 h-6 border-2 border-dashed border-white/60 rounded-full" />
              </div>
            </div>

            {/* Instructions */}
            <div className="absolute top-20 left-0 right-0 text-center">
              <div className="bg-black/50 backdrop-blur-sm text-white px-4 py-2 rounded-lg inline-block">
                <p className="text-sm font-semibold">Position patient within frame</p>
                <p className="text-xs text-white/80 mt-1">Ensure full body is visible</p>
              </div>
            </div>

            {/* Bottom instructions */}
            <div className="absolute bottom-24 left-0 right-0 text-center">
              <div className="bg-blue-600/80 backdrop-blur-sm text-white px-4 py-2 rounded-lg inline-block">
                <p className="text-sm font-semibold">Using Rear Camera</p>
                <p className="text-xs text-white/90 mt-1">Tap button below to start recording</p>
              </div>
            </div>
          </div>
        )}

        {/* Recording Timer with Progress */}
        {isRecording && (
          <div className="absolute top-4 right-4 left-4">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center space-x-2 bg-red-600 text-white px-4 py-2 rounded-full">
                <div className="w-2 h-2 bg-white rounded-full animate-pulse" />
                <span className="font-mono font-bold">{formatTime(recordingTime)}</span>
              </div>
              <div className="bg-black/50 text-white px-3 py-1 rounded-full text-sm">
                {recordingTime < MIN_RECORDING_TIME ? (
                  <span className="text-yellow-400">Min: {MIN_RECORDING_TIME}s</span>
                ) : (
                  <span>Max: {MAX_RECORDING_TIME}s</span>
                )}
              </div>
            </div>
            {/* Progress bar */}
            <div className="w-full h-2 bg-gray-700/50 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-1000 ${
                  recordingTime < MIN_RECORDING_TIME
                    ? 'bg-yellow-500'
                    : 'bg-green-500'
                }`}
                style={{ width: `${Math.min((recordingTime / MAX_RECORDING_TIME) * 100, 100)}%` }}
              />
            </div>
            {recordingTime < MIN_RECORDING_TIME && (
              <p className="text-yellow-400 text-xs text-center mt-2">
                Record at least {MIN_RECORDING_TIME}s to save
              </p>
            )}
          </div>
        )}

        {/* Patient Info */}
        {selectedPatient && (
          <div className="absolute top-4 left-4 bg-black/50 backdrop-blur-sm text-white px-3 py-2 rounded-lg">
            <p className="font-semibold text-sm">{selectedPatient.name}</p>
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="absolute bottom-0 left-0 right-0 p-6 bg-gradient-to-t from-black/80 to-transparent">
        <div className="flex items-center justify-center space-x-8">
          {!isRecording ? (
            <button
              onClick={startRecording}
              disabled={isProcessing}
              className="w-20 h-20 bg-red-600 rounded-full flex items-center justify-center shadow-2xl active:scale-95 transition-transform"
            >
              <div className="w-8 h-8 bg-white rounded-full" />
            </button>
          ) : (
            <button
              onClick={stopRecording}
              className="w-20 h-20 bg-gray-800 border-4 border-white rounded-full flex items-center justify-center shadow-2xl active:scale-95 transition-transform"
            >
              <Square className="w-8 h-8 text-white" />
            </button>
          )}
        </div>

        <p className="text-white text-center mt-4 text-sm">
          {isRecording
            ? `Tap to stop (${MIN_RECORDING_TIME}s min, ${MAX_RECORDING_TIME}s max)`
            : `Tap to start (${MIN_RECORDING_TIME}s - ${MAX_RECORDING_TIME}s)`}
        </p>
      </div>

      {/* Processing Overlay */}
      {isProcessing && (
        <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center">
          <div className="w-16 h-16 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-white mt-4 font-semibold">Processing 3D data...</p>
          <p className="text-gray-400 text-sm">Running on your device</p>
        </div>
      )}
    </div>
  );
}
