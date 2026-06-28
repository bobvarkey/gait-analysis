import { useRef, useState, useEffect } from 'react';
import { Camera, Square, Circle, SwitchCamera } from 'lucide-react';

interface CameraRecorderProps {
  onRecordingComplete: (duration: number, blob: Blob) => void;
  positioningGuideType: 'full-body' | 'hand';
  autoStopDuration?: number;
  allowContinueAfterAutoStop?: boolean;
}

export default function CameraRecorder({ onRecordingComplete, positioningGuideType, autoStopDuration, allowContinueAfterAutoStop }: CameraRecorderProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startTimeRef = useRef<number>(0);
  const autoStopTimeoutRef = useRef<number | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [hasCamera, setHasCamera] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('environment');
  const [showContinuePrompt, setShowContinuePrompt] = useState(false);

  useEffect(() => {
    const cleanup = startCamera();
    return () => {
      stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facingMode]);

  useEffect(() => {
    let interval: number;
    if (isRecording) {
      interval = window.setInterval(() => {
        setRecordingTime(Math.floor((Date.now() - startTimeRef.current) / 1000));
      }, 100);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isRecording]);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: facingMode,
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: false
      });

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        setHasCamera(true);
      }
    } catch (err) {
      console.error('Error accessing camera:', err);
      setHasCamera(false);
    }
  };

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
    }
  };

  const startRecording = () => {
    if (!videoRef.current || !videoRef.current.srcObject) return;

    const stream = videoRef.current.srcObject as MediaStream;
    const mediaRecorder = new MediaRecorder(stream, {
      mimeType: 'video/webm;codecs=vp8'
    });

    chunksRef.current = [];
    mediaRecorderRef.current = mediaRecorder;

    mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        chunksRef.current.push(event.data);
      }
    };

    mediaRecorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: 'video/webm' });
      const duration = Math.floor((Date.now() - startTimeRef.current) / 1000);
      onRecordingComplete(duration, blob);
    };

    startTimeRef.current = Date.now();
    mediaRecorder.start();
    setIsRecording(true);
    setRecordingTime(0);

    if (autoStopDuration) {
      autoStopTimeoutRef.current = window.setTimeout(() => {
        if (allowContinueAfterAutoStop) {
          setShowContinuePrompt(true);
        } else {
          stopRecording();
        }
      }, autoStopDuration * 1000);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);

      if (autoStopTimeoutRef.current) {
        clearTimeout(autoStopTimeoutRef.current);
        autoStopTimeoutRef.current = null;
      }
    }
  };

  const toggleCamera = () => {
    stopCamera();
    setFacingMode(prev => prev === 'user' ? 'environment' : 'user');
  };

  const handleContinueRecording = () => {
    setShowContinuePrompt(false);
  };

  const handleFinishRecording = () => {
    setShowContinuePrompt(false);
    stopRecording();
  };

  return (
    <div className="relative w-full max-w-4xl mx-auto">
      <div className="relative bg-black rounded-2xl overflow-hidden shadow-2xl">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="w-full h-auto"
        />

        {hasCamera && (
          <>
            <svg className="absolute inset-0 w-full h-full pointer-events-none">
              {positioningGuideType === 'full-body' ? (
                <rect
                  x="25%"
                  y="10%"
                  width="50%"
                  height="80%"
                  fill="none"
                  stroke="rgba(59, 130, 246, 0.9)"
                  strokeWidth="6"
                  strokeDasharray="20,10"
                  rx="16"
                  className="animate-pulse"
                />
              ) : (
                <rect
                  x="30%"
                  y="30%"
                  width="40%"
                  height="40%"
                  fill="none"
                  stroke="rgba(59, 130, 246, 0.9)"
                  strokeWidth="6"
                  strokeDasharray="20,10"
                  rx="12"
                  className="animate-pulse"
                />
              )}

              <line x1="50%" y1="0%" x2="50%" y2="100%" stroke="rgba(59, 130, 246, 0.5)" strokeWidth="3" />
              <line x1="0%" y1="50%" x2="100%" y2="50%" stroke="rgba(59, 130, 246, 0.5)" strokeWidth="3" />
            </svg>

            <div className="absolute top-6 left-6 bg-black/70 backdrop-blur-sm px-4 py-3 rounded-lg">
              <p className="text-white text-sm font-medium">
                {positioningGuideType === 'full-body'
                  ? 'Position full body within the blue frame'
                  : 'Position hand within the blue frame'}
              </p>
              {autoStopDuration && !isRecording && (
                <p className="text-blue-300 text-xs mt-1">
                  Recording will auto-stop after {autoStopDuration}s and analyze automatically
                </p>
              )}
            </div>

            {!isRecording && (
              <button
                onClick={toggleCamera}
                className="absolute top-6 right-6 bg-black/70 backdrop-blur-sm p-3 rounded-lg hover:bg-black/90 transition-colors"
                title="Switch camera"
              >
                <SwitchCamera className="w-6 h-6 text-white" />
              </button>
            )}

            {isRecording && (
              <div className="absolute top-6 right-6 bg-red-600 px-4 py-2 rounded-lg flex items-center space-x-2">
                <Circle className="w-3 h-3 fill-white animate-pulse" />
                <span className="text-white font-mono font-bold">
                  {Math.floor(recordingTime / 60)}:{(recordingTime % 60).toString().padStart(2, '0')}
                </span>
              </div>
            )}

            {showContinuePrompt && (
              <div className="absolute inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center">
                <div className="bg-white rounded-2xl p-8 max-w-md mx-4 text-center">
                  <p className="text-2xl font-bold text-gray-900 mb-2">
                    {autoStopDuration} seconds reached
                  </p>
                  <p className="text-gray-600 mb-6">
                    Would you like to continue recording for a longer duration?
                  </p>
                  <div className="flex flex-col sm:flex-row gap-3 justify-center">
                    <button
                      onClick={handleFinishRecording}
                      className="bg-blue-600 text-white px-6 py-3 rounded-lg font-semibold hover:bg-blue-700 transition-colors"
                    >
                      Finish & Analyze
                    </button>
                    <button
                      onClick={handleContinueRecording}
                      className="bg-gray-600 text-white px-6 py-3 rounded-lg font-semibold hover:bg-gray-700 transition-colors"
                    >
                      Continue Recording
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {!hasCamera && (
          <div className="absolute inset-0 flex items-center justify-center bg-gray-900">
            <div className="text-center text-white">
              <Camera className="w-16 h-16 mx-auto mb-4 opacity-50" />
              <p className="text-lg">Camera not available</p>
              <p className="text-sm text-gray-400 mt-2">Please allow camera access</p>
            </div>
          </div>
        )}
      </div>

      <div className="flex justify-center mt-6 space-x-4">
        {!isRecording ? (
          <button
            onClick={startRecording}
            disabled={!hasCamera}
            className="bg-red-600 text-white px-8 py-4 rounded-xl font-semibold hover:bg-red-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2 text-lg shadow-lg"
          >
            <Circle className="w-6 h-6" />
            <span>Start Recording</span>
          </button>
        ) : (
          <button
            onClick={stopRecording}
            className="bg-blue-600 text-white px-8 py-4 rounded-xl font-semibold hover:bg-blue-700 transition-all flex items-center space-x-2 text-lg shadow-lg"
          >
            <Square className="w-6 h-6" />
            <span>Stop Recording</span>
          </button>
        )}
      </div>
    </div>
  );
}
