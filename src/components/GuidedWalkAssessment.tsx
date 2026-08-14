import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Play, StopCircle, AlertTriangle, CheckCircle2, Loader2, Footprints } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';

export interface GuidedWalkAssessmentProps {
  /** Called when the recorded walking clip is ready for analysis. */
  onComplete: (videoBlob: Blob, videoUrl: string) => void;
  onCancel?: () => void;
  /** Recording duration in seconds. Auto-stops when reached. */
  durationSec?: number;
}

type Phase =
  | 'intro'
  | 'countdown'
  | 'recording'
  | 'tracking-lost'
  | 'stopping'
  | 'complete';

const STAGES = [
  { at: 0.0, cue: 'Walk Forward', hint: 'Begin walking toward the camera.' },
  { at: 0.35, cue: 'Keep Walking', hint: 'Maintain your normal pace.' },
  { at: 0.7, cue: 'Almost Done', hint: 'A few more steps — stay steady.' },
  { at: 0.95, cue: 'Stopping', hint: 'You can stop now, recording is finishing.' },
];

/**
 * Guided walking assessment. Handles instructions, 3-second countdown,
 * timed auto-recording with live progress cues, simulated tracking checks,
 * and automatic hand-off of the recorded clip for analysis.
 */
export const GuidedWalkAssessment: React.FC<GuidedWalkAssessmentProps> = ({
  onComplete,
  onCancel,
  durationSec = 12,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const tickTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const countdownTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const stopTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const trackingLossTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const elapsedRef = useRef(0);
  const pausedElapsedRef = useRef(0);

  const [phase, setPhase] = useState<Phase>('intro');
  const [countdown, setCountdown] = useState(3);
  const [elapsed, setElapsed] = useState(0);
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Start camera on mount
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
      if (tickTimerRef.current) clearInterval(tickTimerRef.current);
      if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
      if (stopTimeoutRef.current) clearTimeout(stopTimeoutRef.current);
      if (trackingLossTimerRef.current) clearTimeout(trackingLossTimerRef.current);
    };
  }, []);

  const clearRecordingTimers = () => {
    if (tickTimerRef.current) {
      clearInterval(tickTimerRef.current);
      tickTimerRef.current = null;
    }
    if (stopTimeoutRef.current) {
      clearTimeout(stopTimeoutRef.current);
      stopTimeoutRef.current = null;
    }
    if (trackingLossTimerRef.current) {
      clearTimeout(trackingLossTimerRef.current);
      trackingLossTimerRef.current = null;
    }
  };

  const scheduleAutoStop = useCallback((remainingSec: number) => {
    stopTimeoutRef.current = setTimeout(() => {
      setPhase('stopping');
      const rec = recorderRef.current;
      if (rec && rec.state !== 'inactive') rec.stop();
    }, remainingSec * 1000);
  }, []);

  const startTicking = useCallback(() => {
    tickTimerRef.current = setInterval(() => {
      elapsedRef.current += 0.1;
      setElapsed(elapsedRef.current);
    }, 100);
  }, []);

  const beginRecording = useCallback(() => {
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
      clearRecordingTimers();
      const blob = new Blob(chunksRef.current, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      setPhase('complete');
      onComplete(blob, url);
    };

    elapsedRef.current = 0;
    setElapsed(0);
    setPhase('recording');
    rec.start();
    startTicking();
    scheduleAutoStop(durationSec);

    // Simulated tracking-loss check: ~25% chance mid-recording, so users
    // experience the recovery UX. Replace with real pose visibility when
    // pose detection is wired in.
    const lossAt = 3 + Math.random() * (durationSec - 5);
    if (Math.random() < 0.25) {
      trackingLossTimerRef.current = setTimeout(() => {
        // Only trigger if still recording
        const r = recorderRef.current;
        if (r && r.state === 'recording') {
          pausedElapsedRef.current = elapsedRef.current;
          try { r.pause(); } catch { /* noop */ }
          if (tickTimerRef.current) {
            clearInterval(tickTimerRef.current);
            tickTimerRef.current = null;
          }
          if (stopTimeoutRef.current) {
            clearTimeout(stopTimeoutRef.current);
            stopTimeoutRef.current = null;
          }
          setPhase('tracking-lost');
        }
      }, lossAt * 1000);
    }
  }, [durationSec, onComplete, scheduleAutoStop, startTicking]);

  const resumeAfterTrackingLost = useCallback(() => {
    const rec = recorderRef.current;
    if (!rec) return;
    try { rec.resume(); } catch { /* noop */ }
    setPhase('recording');
    startTicking();
    const remaining = Math.max(1, durationSec - pausedElapsedRef.current);
    scheduleAutoStop(remaining);
  }, [durationSec, scheduleAutoStop, startTicking]);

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
          beginRecording();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }, [beginRecording]);

  const forceStop = useCallback(() => {
    setPhase('stopping');
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') rec.stop();
  }, []);

  const progressPct = Math.min(100, (elapsed / durationSec) * 100);
  const activeStage =
    [...STAGES].reverse().find(s => elapsed / durationSec >= s.at) ?? STAGES[0];

  if (cameraError) {
    return (
      <div className="glass-card p-6 text-center space-y-3">
        <AlertTriangle className="h-8 w-8 text-yellow-500 mx-auto" />
        <p className="font-medium">{cameraError}</p>
        {onCancel && <Button variant="outline" onClick={onCancel}>Back</Button>}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Camera + overlays */}
      <div className="video-container relative w-full aspect-video bg-muted rounded-lg overflow-hidden">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="w-full h-full object-cover"
          style={{ transform: 'scaleX(-1)' }}
        />

        {/* Faint stick-figure alignment guide */}
        <svg
          className="absolute inset-0 w-full h-full pointer-events-none opacity-40"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          <ellipse cx="50" cy="14" rx="5" ry="6" fill="none" stroke="hsl(174, 72%, 56%)" strokeWidth="0.4" />
          <line x1="50" y1="20" x2="50" y2="50" stroke="hsl(174, 72%, 56%)" strokeWidth="0.4" />
          <line x1="50" y1="28" x2="36" y2="42" stroke="hsl(174, 72%, 56%)" strokeWidth="0.4" />
          <line x1="50" y1="28" x2="64" y2="42" stroke="hsl(174, 72%, 56%)" strokeWidth="0.4" />
          <line x1="50" y1="50" x2="42" y2="78" stroke="hsl(174, 72%, 56%)" strokeWidth="0.4" />
          <line x1="50" y1="50" x2="58" y2="78" stroke="hsl(174, 72%, 56%)" strokeWidth="0.4" />
          <line x1="42" y1="78" x2="42" y2="94" stroke="hsl(174, 72%, 56%)" strokeWidth="0.4" />
          <line x1="58" y1="78" x2="58" y2="94" stroke="hsl(174, 72%, 56%)" strokeWidth="0.4" />
        </svg>

        {/* Countdown */}
        <AnimatePresence>
          {phase === 'countdown' && (
            <motion.div
              key="countdown"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 flex flex-col items-center justify-center bg-background/50 backdrop-blur-sm"
            >
              <p className="text-sm uppercase tracking-widest text-muted-foreground mb-2">
                Recording starts in
              </p>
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

        {/* Live cue during recording */}
        {phase === 'recording' && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1">
            <div className="flex items-center gap-2 bg-destructive/90 px-4 py-1.5 rounded-full">
              <div className="w-2.5 h-2.5 rounded-full bg-white recording-pulse" />
              <span className="font-mono text-sm font-medium text-white">
                {elapsed.toFixed(1)}s / {durationSec}s
              </span>
            </div>
            <div className="bg-card/85 backdrop-blur-sm border border-primary/40 px-4 py-1 rounded-full">
              <span className="text-sm font-semibold text-primary">{activeStage.cue}</span>
            </div>
          </div>
        )}

        {/* Tracking lost */}
        <AnimatePresence>
          {phase === 'tracking-lost' && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-background/70 backdrop-blur-sm flex items-center justify-center p-6"
            >
              <div className="text-center max-w-sm space-y-3">
                <AlertTriangle className="h-10 w-10 text-yellow-500 mx-auto" />
                <p className="text-lg font-semibold">Tracking lost</p>
                <p className="text-sm text-muted-foreground">
                  Step back into frame and align yourself with the outline, then continue.
                </p>
                <Button onClick={resumeAfterTrackingLost} size="lg">
                  <Play className="h-4 w-4 mr-2" />
                  Resume Assessment
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Stopping */}
        {phase === 'stopping' && (
          <div className="absolute inset-0 bg-background/60 backdrop-blur-sm flex items-center justify-center">
            <div className="text-center space-y-2">
              <Loader2 className="h-8 w-8 animate-spin text-primary mx-auto" />
              <p className="text-sm font-medium">Finalizing recording…</p>
            </div>
          </div>
        )}
      </div>

      {/* Progress bar */}
      {(phase === 'recording' || phase === 'tracking-lost' || phase === 'stopping') && (
        <div className="glass-card p-4 space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium">{activeStage.cue}</span>
            <span className="font-mono text-muted-foreground">
              {Math.round(progressPct)}%
            </span>
          </div>
          <Progress value={progressPct} className="h-2" />
          <p className="text-xs text-muted-foreground">{activeStage.hint}</p>
        </div>
      )}

      {/* Intro / instructions */}
      {phase === 'intro' && (
        <div className="glass-card p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-primary/10 shrink-0">
              <Footprints className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h3 className="text-lg font-semibold mb-1">Guided Walking Assessment</h3>
              <p className="text-sm text-muted-foreground">
                When the countdown finishes, walk in a straight line toward the camera at
                your normal walking speed for 4–6 meters until you are told to stop. 
                Keep the walkway short to minimize spatial drift. Recording will end
                automatically once enough walking data has been collected.
              </p>
            </div>
          </div>

          <ol className="space-y-2 text-sm">
            {[
              'Stand where your full body is visible in the outline.',
              'Wait for the 3-second countdown.',
              'Walk forward at your normal pace when prompted.',
              'Follow the on-screen cues — recording stops automatically.',
            ].map((step, i) => (
              <li key={i} className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-primary/15 text-primary text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5">
                  {i + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>

          <div className="flex gap-3">
            <Button onClick={startCountdown} size="lg" className="flex-1">
              <Play className="h-5 w-5 mr-2" />
              Start Countdown
            </Button>
            {onCancel && (
              <Button onClick={onCancel} variant="ghost" size="lg">Cancel</Button>
            )}
          </div>
        </div>
      )}

      {/* Emergency stop while recording */}
      {phase === 'recording' && (
        <div className="flex justify-center">
          <Button onClick={forceStop} variant="outline" size="sm">
            <StopCircle className="h-4 w-4 mr-2" />
            Stop Early
          </Button>
        </div>
      )}

      {/* Complete (brief flash before parent transitions to analyze) */}
      {phase === 'complete' && (
        <div className="glass-card p-4 flex items-center gap-3 justify-center">
          <CheckCircle2 className="h-5 w-5 text-green-500" />
          <p className="text-sm font-medium">Recording captured — starting analysis…</p>
        </div>
      )}
    </div>
  );
};

export default GuidedWalkAssessment;
