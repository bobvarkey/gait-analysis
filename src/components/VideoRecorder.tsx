import React, { useRef, useState, useCallback, useEffect } from 'react';
import { Camera, SwitchCamera, StopCircle, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { motion, AnimatePresence } from 'framer-motion';

interface VideoRecorderProps {
  onRecordingComplete: (videoBlob: Blob, videoUrl: string) => void;
  isAnalyzing: boolean;
  mode: 'gait' | 'hand';
}

export const VideoRecorder: React.FC<VideoRecorderProps> = ({
  onRecordingComplete,
  isAnalyzing,
  mode,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [useFrontCamera, setUseFrontCamera] = useState(false);
  const [hasStream, setHasStream] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [showLandscapeHint, setShowLandscapeHint] = useState(false);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setHasStream(false);
  }, []);

  const startCamera = useCallback(async (facingFront: boolean) => {
    setIsStarting(true);
    setCameraError(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera API not supported in this browser.');
      }

      // Stop any existing stream first
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }

      const constraints: MediaStreamConstraints = {
        video: {
          facingMode: facingFront ? 'user' : { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      };

      const newStream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = newStream;

      if (videoRef.current) {
        videoRef.current.srcObject = newStream;
        try {
          await videoRef.current.play();
        } catch {
          /* autoplay may need user gesture; ignore */
        }
      }
      setHasStream(true);
    } catch (err) {
      const e = err as DOMException;
      let msg = 'Unable to access the camera.';
      if (e?.name === 'NotAllowedError' || e?.name === 'SecurityError') {
        msg = 'Camera permission denied. Allow camera access in your browser settings, then tap "Start camera".';
      } else if (e?.name === 'NotFoundError' || e?.name === 'OverconstrainedError') {
        msg = 'No suitable camera found on this device.';
      } else if (e?.name === 'NotReadableError') {
        msg = 'Camera is in use by another app. Close it and try again.';
      } else if (e?.message) {
        msg = e.message;
      }
      setCameraError(msg);
      setHasStream(false);
      console.error('getUserMedia error:', err);
    } finally {
      setIsStarting(false);
    }
  }, []);

  // Try to start once on mount. If it fails (no gesture / denied), the user
  // can retry via the on-screen "Start camera" button.
  useEffect(() => {
    startCamera(useFrontCamera);
    return () => {
      stopStream();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handleResize = () => {
      const landscape = window.innerWidth > window.innerHeight;
      if (mode === 'gait' && !landscape && !isRecording) {
        setShowLandscapeHint(true);
      } else {
        setShowLandscapeHint(false);
      }
    };
    window.addEventListener('resize', handleResize);
    handleResize();
    return () => window.removeEventListener('resize', handleResize);
  }, [mode, isRecording]);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    if (isRecording) {
      interval = setInterval(() => setRecordingTime((p) => p + 1), 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isRecording]);

  const toggleCamera = () => {
    const next = !useFrontCamera;
    setUseFrontCamera(next);
    startCamera(next);
  };

  const startRecording = () => {
    const stream = streamRef.current;
    if (!stream) return;

    chunksRef.current = [];
    let mediaRecorder: MediaRecorder;
    try {
      mediaRecorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9' });
    } catch {
      mediaRecorder = new MediaRecorder(stream);
    }

    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    mediaRecorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      onRecordingComplete(blob, url);
    };

    mediaRecorderRef.current = mediaRecorder;
    mediaRecorder.start();
    setIsRecording(true);
    setRecordingTime(0);
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="video-container relative w-full aspect-video bg-black/60 rounded-lg overflow-hidden">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className="w-full h-full object-cover"
      />

      {/* Permission / error fallback */}
      {!hasStream && (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 bg-background/85 backdrop-blur-sm">
          {cameraError ? (
            <>
              <AlertCircle className="h-10 w-10 text-destructive mb-3" />
              <p className="font-medium mb-1">Camera unavailable</p>
              <p className="text-sm text-muted-foreground max-w-xs mb-4">{cameraError}</p>
            </>
          ) : (
            <>
              <Camera className="h-10 w-10 text-primary mb-3" />
              <p className="font-medium mb-1">Camera ready</p>
              <p className="text-sm text-muted-foreground max-w-xs mb-4">
                Tap below to enable your camera for capture.
              </p>
            </>
          )}
          <Button
            onClick={() => startCamera(useFrontCamera)}
            disabled={isStarting}
          >
            <Camera className="h-4 w-4 mr-2" />
            {isStarting ? 'Starting…' : 'Start camera'}
          </Button>
        </div>
      )}

      {/* Silhouette Guide Overlay */}
      {hasStream && !isRecording && (
        <div className="silhouette-guide pointer-events-none">
          <svg
            className="absolute inset-0 w-full h-full opacity-30"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
          >
            {mode === 'gait' ? (
              <>
                <line x1="50" y1="10" x2="50" y2="90" stroke="hsl(174, 72%, 56%)" strokeWidth="0.5" strokeDasharray="2,2" />
                <ellipse cx="50" cy="15" rx="5" ry="6" fill="none" stroke="hsl(174, 72%, 56%)" strokeWidth="0.3" />
                <line x1="50" y1="21" x2="50" y2="45" stroke="hsl(174, 72%, 56%)" strokeWidth="0.3" />
                <line x1="50" y1="45" x2="40" y2="75" stroke="hsl(174, 72%, 56%)" strokeWidth="0.3" />
                <line x1="50" y1="45" x2="60" y2="75" stroke="hsl(174, 72%, 56%)" strokeWidth="0.3" />
                <line x1="50" y1="28" x2="38" y2="40" stroke="hsl(174, 72%, 56%)" strokeWidth="0.3" />
                <line x1="50" y1="28" x2="62" y2="40" stroke="hsl(174, 72%, 56%)" strokeWidth="0.3" />
              </>
            ) : (
              <>
                <rect x="35" y="20" width="30" height="60" rx="2" fill="none" stroke="hsl(174, 72%, 56%)" strokeWidth="0.3" strokeDasharray="2,2" />
                <text x="50" y="50" textAnchor="middle" fill="hsl(174, 72%, 56%)" fontSize="4">
                  Position hands here
                </text>
              </>
            )}
          </svg>
        </div>
      )}

      {/* Recording Timer */}
      <AnimatePresence>
        {isRecording && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="absolute top-4 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-destructive/90 px-4 py-2 rounded-full"
          >
            <div className="w-3 h-3 rounded-full bg-foreground recording-pulse" />
            <span className="font-mono text-lg font-medium text-foreground">
              {formatTime(recordingTime)}
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Landscape Mode Hint */}
      <AnimatePresence>
        {showLandscapeHint && hasStream && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-background/80 backdrop-blur-sm flex items-center justify-center"
          >
            <div className="text-center p-6">
              <div className="text-4xl mb-4">📱↔️</div>
              <p className="text-lg font-medium">Rotate to Landscape</p>
              <p className="text-sm text-muted-foreground mt-2">
                For best gait capture, use landscape orientation
              </p>
              <Button
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={() => setShowLandscapeHint(false)}
              >
                Continue Anyway
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Controls */}
      {hasStream && (
        <div className="absolute bottom-4 left-0 right-0 flex items-center justify-center gap-4">
          <Button
            variant="outline"
            size="icon"
            onClick={toggleCamera}
            disabled={isRecording || isAnalyzing || isStarting}
            className="bg-card/80 backdrop-blur-sm border-border/50 hover:bg-card"
          >
            <SwitchCamera className="h-5 w-5" />
          </Button>

          {!isRecording ? (
            <Button
              onClick={startRecording}
              disabled={isAnalyzing}
              className="h-16 w-16 rounded-full bg-primary hover:bg-primary/90 text-primary-foreground shadow-lg"
            >
              <Camera className="h-8 w-8" />
            </Button>
          ) : (
            <Button
              onClick={stopRecording}
              className="h-16 w-16 rounded-full bg-destructive hover:bg-destructive/90 text-destructive-foreground shadow-lg"
            >
              <StopCircle className="h-8 w-8" />
            </Button>
          )}

          <div className="w-10" />
        </div>
      )}

      {/* Camera Mode Indicator */}
      {hasStream && (
        <div className="absolute top-4 right-4 px-3 py-1 rounded-full bg-card/80 backdrop-blur-sm border border-border/50">
          <span className="text-xs font-medium text-muted-foreground">
            {useFrontCamera ? 'Front' : 'Back'} Camera
          </span>
        </div>
      )}
    </div>
  );
};
