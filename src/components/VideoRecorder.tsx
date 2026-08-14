import React, { useRef, useState, useCallback, useEffect } from 'react';
import { Camera, SwitchCamera, StopCircle, Play } from 'lucide-react';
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
  
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [useFrontCamera, setUseFrontCamera] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [isLandscape, setIsLandscape] = useState(window.innerWidth > window.innerHeight);
  const [showLandscapeHint, setShowLandscapeHint] = useState(false);

  const startCamera = useCallback(async () => {
    try {
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }

      const constraints: MediaStreamConstraints = {
        video: {
          facingMode: useFrontCamera ? 'user' : 'environment',
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      };

      const newStream = await navigator.mediaDevices.getUserMedia(constraints);
      setStream(newStream);

      if (videoRef.current) {
        videoRef.current.srcObject = newStream;
      }
    } catch (error) {
      console.error('Error accessing camera:', error);
    }
  }, [useFrontCamera, stream]);

  useEffect(() => {
    startCamera();
    return () => {
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (stream) {
      startCamera();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useFrontCamera]);

  useEffect(() => {
    const handleResize = () => {
      const landscape = window.innerWidth > window.innerHeight;
      setIsLandscape(landscape);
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
      interval = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isRecording]);

  const toggleCamera = () => {
    setUseFrontCamera(prev => !prev);
  };

  const startRecording = () => {
    if (!stream) return;

    chunksRef.current = [];
    const mediaRecorder = new MediaRecorder(stream, {
      mimeType: 'video/webm;codecs=vp9',
      videoBitsPerSecond: 5000000, // High quality for analysis
    });

    mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        chunksRef.current.push(event.data);
      }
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
    <div className="video-container relative w-full aspect-video">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className="w-full h-full object-cover"
        // Mirror the live preview like a mirror. The underlying MediaStream is
        // unchanged, so pose detection and measurements are unaffected.
        style={{ transform: 'scaleX(-1)' }}
      />

      {/* Silhouette Guide Overlay */}
      {!isRecording && (
        <div className="silhouette-guide">
          <svg
            className={`absolute inset-0 w-full h-full ${mode === 'gait' ? 'opacity-30' : 'opacity-100'}`}
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
          >
            {mode === 'gait' ? (
              // Walking person silhouette guide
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
              // Hand mode: dark mask with a highlighted center bounding box.
              <>
                {/* Semi-transparent dark mask with a cut-out for the target box */}
                <mask id="hand-target-mask">
                  <rect width="100" height="100" fill="white" />
                  <rect x="28" y="22" width="44" height="56" rx="3" fill="black" />
                </mask>
                <rect
                  width="100"
                  height="100"
                  fill="hsl(215 28% 6% / 0.55)"
                  mask="url(#hand-target-mask)"
                  style={{ pointerEvents: 'none' }}
                />
                {/* Highlighted bounding box */}
                <rect
                  x="28" y="22" width="44" height="56" rx="3"
                  fill="none"
                  stroke="hsl(174, 72%, 56%)"
                  strokeWidth="0.5"
                />
                {/* Corner accents */}
                {[
                  ['28','22','32','22','28','22','28','26'],
                  ['72','22','68','22','72','22','72','26'],
                  ['28','78','32','78','28','78','28','74'],
                  ['72','78','68','78','72','78','72','74'],
                ].map((c, i) => (
                  <g key={i} stroke="hsl(174, 72%, 56%)" strokeWidth="1">
                    <line x1={c[0]} y1={c[1]} x2={c[2]} y2={c[3]} />
                    <line x1={c[4]} y1={c[5]} x2={c[6]} y2={c[7]} />
                  </g>
                ))}
                <text
                  x="50" y="16"
                  textAnchor="middle"
                  fill="hsl(174, 72%, 56%)"
                  fontSize="3.2"
                  fontWeight="600"
                  style={{ letterSpacing: '0.15px' }}
                >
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
        {showLandscapeHint && (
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
      <div className="absolute bottom-4 left-0 right-0 flex items-center justify-center gap-4">
        <Button
          variant="outline"
          size="icon"
          onClick={toggleCamera}
          disabled={isRecording || isAnalyzing}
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

        <div className="w-10" /> {/* Spacer for symmetry */}
      </div>

      {/* Camera Mode Indicator */}
      <div className="absolute top-4 right-4 px-3 py-1 rounded-full bg-card/80 backdrop-blur-sm border border-border/50">
        <span className="text-xs font-medium text-muted-foreground">
          {useFrontCamera ? 'Front' : 'Back'} Camera
        </span>
      </div>
    </div>
  );
};
