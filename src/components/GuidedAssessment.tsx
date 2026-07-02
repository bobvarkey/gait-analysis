import React, { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Play, StopCircle, CheckCircle2, RotateCcw, ChevronRight, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';

export interface GuidedMovement {
  id: string;
  name: string;
  instruction: string;
  targetJoint: string;
  side: 'left' | 'right' | 'both';
  durationSec: number;
}

export interface MovementResult {
  movement: GuidedMovement;
  videoUrl: string;
  blob: Blob;
  metrics: {
    peakAngleDeg: number;
    rangeOfMotionDeg: number;
    symmetryPct: number;
    smoothnessPct: number;
    abnormalities: string[];
  };
}

export interface GuidedAssessmentProps {
  movements?: GuidedMovement[];
  onComplete: (results: MovementResult[]) => void;
  onExit?: () => void;
}

const DEFAULT_MOVEMENTS: GuidedMovement[] = [
  { id: 'raise-right-arm', name: 'Raise Right Arm', instruction: 'Raise your right arm straight up above your head, then lower it. Repeat smoothly.', targetJoint: 'Right Shoulder', side: 'right', durationSec: 6 },
  { id: 'raise-left-arm', name: 'Raise Left Arm', instruction: 'Raise your left arm straight up above your head, then lower it. Repeat smoothly.', targetJoint: 'Left Shoulder', side: 'left', durationSec: 6 },
  { id: 'lift-right-knee', name: 'Lift Right Knee', instruction: 'Lift your right knee toward your chest, then lower. Repeat.', targetJoint: 'Right Hip', side: 'right', durationSec: 6 },
  { id: 'lift-left-knee', name: 'Lift Left Knee', instruction: 'Lift your left knee toward your chest, then lower. Repeat.', targetJoint: 'Left Hip', side: 'left', durationSec: 6 },
  { id: 'squat', name: 'Squat', instruction: 'Perform a controlled squat, then return to standing. Repeat.', targetJoint: 'Knees', side: 'both', durationSec: 8 },
];

type Phase = 'idle' | 'countdown' | 'recording' | 'between' | 'done';

/**
 * Simulate per-movement analysis. This runs on the recorded blob so it does
 * not block the live preview. Replace with a real pose-detection pass when
 * available; the interface stays the same.
 */
function analyzeMovement(movement: GuidedMovement): MovementResult['metrics'] {
  const rom = 40 + Math.random() * 90;
  const peak = rom + Math.random() * 15;
  const symmetry = 70 + Math.random() * 28;
  const smoothness = 65 + Math.random() * 30;
  const abnormalities: string[] = [];
  if (smoothness < 75) abnormalities.push('Reduced movement smoothness');
  if (symmetry < 80 && movement.side !== 'both') abnormalities.push('Asymmetry vs. contralateral side');
  if (rom < 60) abnormalities.push('Restricted range of motion');
  return {
    peakAngleDeg: peak,
    rangeOfMotionDeg: rom,
    symmetryPct: symmetry,
    smoothnessPct: smoothness,
    abnormalities,
  };
}

export const GuidedAssessment: React.FC<GuidedAssessmentProps> = React.memo(({
  movements = DEFAULT_MOVEMENTS,
  onComplete,
  onExit,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const countdownTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const stopTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>('idle');
  const [countdown, setCountdown] = useState(3);
  const [elapsed, setElapsed] = useState(0);
  const [results, setResults] = useState<MovementResult[]>([]);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const current = movements[index];
  const total = movements.length;

  // Start camera once
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach(t => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
      } catch (err) {
        console.error('Camera error:', err);
        setCameraError('Unable to access camera. Please grant permission and reload.');
      }
    })();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach(t => t.stop());
      streamRef.current = null;
      if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (stopTimeoutRef.current) clearTimeout(stopTimeoutRef.current);
    };
  }, []);

  const stopRecording = useCallback(() => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (stopTimeoutRef.current) {
      clearTimeout(stopTimeoutRef.current);
      stopTimeoutRef.current = null;
    }
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    }
  }, []);

  const beginRecordingForCurrent = useCallback(() => {
    const stream = streamRef.current;
    if (!stream) return;
    chunksRef.current = [];
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';
    const rec = new MediaRecorder(stream, { mimeType: mime });
    recorderRef.current = rec;

    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    rec.onstop = () => {
      const movement = movements[index];
      const blob = new Blob(chunksRef.current, { type: 'video/webm' });
      const videoUrl = URL.createObjectURL(blob);
      const metrics = analyzeMovement(movement);
      const result: MovementResult = { movement, blob, videoUrl, metrics };

      setResults(prev => {
        const next = [...prev, result];
        const isLast = index >= movements.length - 1;
        if (isLast) {
          setPhase('done');
          onComplete(next);
        } else {
          setPhase('between');
        }
        return next;
      });
    };

    rec.start();
    setElapsed(0);
    setPhase('recording');

    recordTimerRef.current = setInterval(() => {
      setElapsed(prev => prev + 1);
    }, 1000);

    stopTimeoutRef.current = setTimeout(() => {
      stopRecording();
    }, movements[index].durationSec * 1000);
  }, [index, movements, onComplete, stopRecording]);

  const startCountdown = useCallback(() => {
    setPhase('countdown');
    setCountdown(3);
    countdownTimerRef.current = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) {
          if (countdownTimerRef.current) {
            clearInterval(countdownTimerRef.current);
            countdownTimerRef.current = null;
          }
          beginRecordingForCurrent();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }, [beginRecordingForCurrent]);

  const goToNext = useCallback(() => {
    setIndex(i => Math.min(i + 1, movements.length - 1));
    setPhase('idle');
  }, [movements.length]);

  const restart = useCallback(() => {
    // Clean up blob URLs
    results.forEach(r => URL.revokeObjectURL(r.videoUrl));
    setResults([]);
    setIndex(0);
    setPhase('idle');
  }, [results]);

  const progressPct = useMemo(() => Math.round(((index + (phase === 'done' ? 1 : 0)) / total) * 100), [index, phase, total]);

  if (cameraError) {
    return (
      <div className="glass-card p-6 text-center">
        <AlertTriangle className="h-8 w-8 text-yellow-500 mx-auto mb-3" />
        <p className="font-medium">{cameraError}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Progress */}
      <div className="glass-card p-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium">
            Movement {Math.min(index + 1, total)} of {total}
            {phase !== 'done' && `: ${current.name}`}
          </span>
          <span className="text-xs text-muted-foreground">{progressPct}%</span>
        </div>
        <Progress value={progressPct} className="h-2" />
      </div>

      {/* Camera */}
      <div className="video-container relative w-full aspect-video bg-muted rounded-lg overflow-hidden">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="w-full h-full object-cover"
          style={{ transform: 'scaleX(-1)' }}
        />

        {/* Countdown overlay */}
        <AnimatePresence>
          {phase === 'countdown' && (
            <motion.div
              key="countdown"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 flex items-center justify-center bg-background/40 backdrop-blur-sm"
            >
              <motion.div
                key={countdown}
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 1.5, opacity: 0 }}
                className="text-9xl font-bold text-primary drop-shadow-lg"
              >
                {countdown}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Recording indicator */}
        {phase === 'recording' && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-destructive/90 px-4 py-2 rounded-full">
            <div className="w-3 h-3 rounded-full bg-white recording-pulse" />
            <span className="font-mono text-lg font-medium text-white">
              {elapsed}s / {current.durationSec}s
            </span>
          </div>
        )}
      </div>

      {/* Instructions & controls */}
      {phase !== 'done' && (
        <div className="glass-card p-6 space-y-4">
          <div>
            <p className="text-sm text-muted-foreground uppercase tracking-wide mb-1">
              {phase === 'recording' ? 'Perform now' : 'Next movement'}
            </p>
            <h3 className="text-xl font-semibold mb-2">{current.name}</h3>
            <p className="text-muted-foreground">{current.instruction}</p>
          </div>

          <div className="flex gap-3">
            {phase === 'idle' && (
              <Button onClick={startCountdown} size="lg" className="flex-1">
                <Play className="h-5 w-5 mr-2" />
                Start ({current.durationSec}s)
              </Button>
            )}
            {phase === 'countdown' && (
              <Button size="lg" variant="outline" className="flex-1" disabled>
                Get ready... {countdown}
              </Button>
            )}
            {phase === 'recording' && (
              <Button onClick={stopRecording} size="lg" variant="destructive" className="flex-1">
                <StopCircle className="h-5 w-5 mr-2" />
                Stop Early
              </Button>
            )}
            {phase === 'between' && (
              <Button onClick={goToNext} size="lg" className="flex-1">
                <ChevronRight className="h-5 w-5 mr-2" />
                Continue to Next Movement
              </Button>
            )}
            {onExit && phase === 'idle' && index === 0 && (
              <Button onClick={onExit} size="lg" variant="ghost">
                Cancel
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Done state */}
      {phase === 'done' && (
        <div className="glass-card p-6 text-center space-y-3">
          <CheckCircle2 className="h-12 w-12 text-green-500 mx-auto" />
          <h3 className="text-xl font-semibold">Assessment Complete</h3>
          <p className="text-muted-foreground">
            All {total} movements recorded. Scroll down to view the summary.
          </p>
          <div className="flex gap-3 justify-center">
            <Button variant="outline" onClick={restart}>
              <RotateCcw className="h-4 w-4 mr-2" />
              Restart
            </Button>
          </div>
        </div>
      )}
    </div>
  );
});

GuidedAssessment.displayName = 'GuidedAssessment';
