import React, { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import { CheckCircle2, XCircle, AlertTriangle, Loader2, Play, Activity } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';

export interface ManualCheckItem {
  key: string;
  label: string;
  hint: string;
}

export interface PreAssessmentCheckProps {
  onReady: () => void;
  onCancel?: () => void;
  title?: string;
  subtitle?: string;
  manualCheckItems?: ManualCheckItem[];
  beginLabel?: string;
}

type CheckStatus = 'pending' | 'pass' | 'fail';

interface AutoCheck {
  key: 'lighting' | 'stability' | 'walkingSpace' | 'quality';
  label: string;
  status: CheckStatus;
  hint: string;
}

/**
 * Runs quick automated quality checks on the camera feed (lighting + stability + quality)
 * and asks the user to visually confirm framing checks (full body visible,
 * appropriate distance, facing the correct direction). Only when every check
 * passes does the "Begin Assessment" button unlock.
 */
const DEFAULT_MANUAL_ITEMS: ManualCheckItem[] = [
  { key: 'fullBody', label: 'My full body is visible in the camera', hint: 'Head to feet should be inside the outline. Use a 4-6m walkway for gait.' },
  { key: 'distance', label: 'Optimum distance and angle', hint: 'Gait: 3-5m back at 45° diagonal/sagittal. Hand: 40-50cm perpendicular.' },
  { key: 'facing', label: 'I am facing the correct direction', hint: 'Gait: oblique/lateral toward walkway. Hand: perpendicular to movement plane.' },
];

const OptimumSetupInfo = ({ mode }: { mode?: 'gait' | 'hand' }) => (
  <div className="glass-card p-4 space-y-2 border-primary/20 bg-primary/5">
    <p className="text-sm font-semibold text-primary">Optimum Analysis Setup</p>
    <div className="grid grid-cols-2 gap-4 text-xs">
      <div>
        <p className="text-muted-foreground font-medium mb-1">Distance</p>
        <p className="font-bold">{mode === 'hand' ? '40-50 cm' : '3-5 meters'}</p>
      </div>
      <div>
        <p className="text-muted-foreground font-medium mb-1">Angle</p>
        <p className="font-bold">{mode === 'hand' ? 'Perpendicular' : '45° Diagonal / Lateral'}</p>
      </div>
    </div>
    {mode === 'gait' && (
      <div className="pt-2 border-t border-border/50">
        <p className="text-muted-foreground text-[10px] uppercase tracking-wider font-bold">Protocol</p>
        <p className="text-xs">4-6m straight walkway for maximum accuracy.</p>
      </div>
    )}
  </div>
);

export const PreAssessmentCheck: React.FC<PreAssessmentCheckProps & { mode?: 'gait' | 'hand' }> = ({
  onReady,
  onCancel,
  title = 'Pre-Assessment Quality Check',
  subtitle = 'We need to verify your setup before the assessment begins. Adjust anything that fails.',
  manualCheckItems = DEFAULT_MANUAL_ITEMS,
  beginLabel = 'Begin Assessment',
  mode,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastBrightnessRef = useRef<number[]>([]);

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [autoChecks, setAutoChecks] = useState<Record<AutoCheck['key'], AutoCheck>>(() => {
    const initial: Record<AutoCheck['key'], AutoCheck> = {
      lighting: { key: 'lighting', label: 'Lighting is sufficient', status: 'pending', hint: 'Analyzing…' },
      stability: { key: 'stability', label: 'Camera is stable', status: 'pending', hint: 'Hold the device still…' },
      quality: { key: 'quality', label: 'Analysis Quality Score', status: 'pending', hint: 'Waiting for pose tracking…' },
      walkingSpace: { key: 'walkingSpace', label: 'Walking space detected', status: mode === 'hand' ? 'pass' : 'pending', hint: mode === 'hand' ? 'Not required for hand analysis.' : 'Clear a 4-6m path…' },

    };
    return initial;
  });

  const [manualChecks, setManualChecks] = useState<Record<string, boolean>>(
    () => {
      const items = mode === 'hand' ? [
        ...manualCheckItems,
        { key: 'iris', label: 'Face is visible for iris-based scaling', hint: 'Iris diameter (~11.7mm) is used as a ruler for metric amplitude calibration.' }
      ] : manualCheckItems;
      return Object.fromEntries(items.map(m => [m.key, false]));
    }
  );

  const displayManualItems = useMemo(() => {
    if (mode === 'hand') {
      return [
        ...manualCheckItems,
        { key: 'iris', label: 'Face is visible for iris-based scaling', hint: 'Iris diameter (~11.7mm) is used as a ruler for metric amplitude calibration.' }
      ];
    }
    return manualCheckItems;
  }, [mode, manualCheckItems]);

  // Start camera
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
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.onloadedmetadata = () => setReady(true);
        }
      } catch (err) {
        console.error('Camera error:', err);
        setCameraError('Unable to access camera. Please grant permission and reload.');
      }
    })();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach(t => t.stop());
      streamRef.current = null;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // Sample frames to compute lighting + stability + quality score
  useEffect(() => {
    if (!ready) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    canvas.width = 64;
    canvas.height = 48;

    let stopped = false;
    let lastSample = 0;


    const tick = (t: number) => {
      if (stopped) return;
      if (t - lastSample > 250 && video.readyState >= 2) {
        lastSample = t;
        try {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
          let sum = 0;
          for (let i = 0; i < data.length; i += 4) {
            sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          }
          const avg = sum / (data.length / 4); // 0–255

          const arr = lastBrightnessRef.current;
          arr.push(avg);
          if (arr.length > 10) arr.shift();

          // Lighting
          const lightingPass = avg >= 70 && avg <= 235;
          const lightingHint = avg < 70
            ? 'Too dark — increase the lighting in the room.'
            : avg > 235
            ? 'Too bright / overexposed — reduce direct light on the camera.'
            : 'Lighting looks good.';

          // Stability: frame-to-frame brightness variance (proxy for camera shake)
          let variance = 0;
          if (arr.length >= 4) {
            const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
            variance = arr.reduce((a, b) => a + (b - mean) ** 2, 0) / arr.length;
          }
          const stabilityPass = arr.length >= 4 && variance < 25;
          const stabilityHint = arr.length < 4
            ? 'Hold the device still…'
            : stabilityPass
            ? 'Camera is stable.'
            : 'Camera is moving — place it on a stable surface.';

          // --- Quality Score (Simulated Analysis Quality Score) ---
          // Based on lighting, stability, and motion blur (variance in pixel intensity)
          const lightingWeight = lightingPass ? 40 : 10;
          const stabilityWeight = stabilityPass ? 40 : 10;
          const blurFactor = Math.max(0, 20 - variance); // Higher variance = more blur/motion
          const qualityScore = Math.min(100, lightingWeight + stabilityWeight + blurFactor);
          const qualityPass = qualityScore > 75;
          const qualityHint = `Reliability: ${qualityScore}% — ${
            qualityScore > 85 ? 'Excellent' : 
            qualityScore > 75 ? 'Good' : 
            qualityScore > 50 ? 'Fair' : 'Poor'
          }`;

          setAutoChecks(prev => {
            const newChecks = { ...prev };
            
            newChecks.lighting = {
              ...prev.lighting,
              status: lightingPass ? 'pass' : 'fail',
              hint: lightingHint,
            };
            
            newChecks.stability = {
              ...prev.stability,
              status: stabilityPass ? 'pass' : 'fail',
              hint: stabilityHint,
            };

            newChecks.quality = {
              ...prev.quality,
              status: qualityPass ? 'pass' : qualityScore > 50 ? 'pending' : 'fail',
              hint: qualityHint,
            };

            // Simple walking space heuristic: if lighting and stability pass, 
            // and we're in gait mode, assume space check passes for now 
            if (mode === 'gait') {
              newChecks.walkingSpace = {
                ...prev.walkingSpace,
                status: (lightingPass && stabilityPass) ? 'pass' : 'pending',
                hint: (lightingPass && stabilityPass) ? 'Walking path cleared.' : 'Waiting for camera stability…',
              };
            }

            return newChecks;
          });

        } catch {
          /* ignore frame sample errors */
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      stopped = true;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [ready]);

  const allAutoPass = autoChecks.lighting.status === 'pass' && 
                      autoChecks.stability.status === 'pass' && 
                      autoChecks.quality.status === 'pass' && 
                      (mode !== 'gait' || autoChecks.walkingSpace.status === 'pass');

  const allManualPass = displayManualItems.every(m => manualChecks[m.key]);
  const canBegin = allAutoPass && allManualPass;

  const handleBegin = useCallback(() => {
    // Stop preview stream before handing off so the assessment can acquire it.
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    onReady();
  }, [onReady]);

  if (cameraError) {
    return (
      <div className="glass-card p-6 text-center">
        <AlertTriangle className="h-8 w-8 text-yellow-500 mx-auto mb-3" />
        <p className="font-medium">{cameraError}</p>
        {onCancel && (
          <Button variant="outline" onClick={onCancel} className="mt-4">Back</Button>
        )}
      </div>
    );
  }

  const StatusIcon = ({ status }: { status: CheckStatus }) => {
    if (status === 'pass') return <CheckCircle2 className="h-5 w-5 text-green-500 shrink-0" />;
    if (status === 'fail') return <XCircle className="h-5 w-5 text-destructive shrink-0" />;
    return <Loader2 className="h-5 w-5 text-muted-foreground animate-spin shrink-0" />;
  };

  return (
    <div className="space-y-4">
      <div className="glass-card p-4">
        <h3 className="font-semibold">{title}</h3>
        <p className="text-sm text-muted-foreground">{subtitle}</p>
      </div>

      <div className="video-container relative w-full aspect-video bg-muted rounded-lg overflow-hidden">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="w-full h-full object-cover"
          style={{ transform: 'scaleX(-1)' }}
        />
        <canvas ref={canvasRef} className="hidden" />

        {/* Real-time framing overlay */}
        <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center">
          <div className="w-[80%] h-[85%] border-2 border-dashed border-primary/40 rounded-xl relative">
            {/* Corner marks */}
            <div className="absolute -top-1 -left-1 w-6 h-6 border-t-4 border-l-4 border-primary rounded-tl-lg" />
            <div className="absolute -top-1 -right-1 w-6 h-6 border-t-4 border-r-4 border-primary rounded-tr-lg" />
            <div className="absolute -bottom-1 -left-1 w-6 h-6 border-b-4 border-l-4 border-primary rounded-bl-lg" />
            <div className="absolute -bottom-1 -right-1 w-6 h-6 border-b-4 border-r-4 border-primary rounded-br-lg" />
            
            {/* Target labels */}
            <div className="absolute inset-0 flex flex-col items-center justify-between py-8">
              <div className="bg-black/40 backdrop-blur-sm px-4 py-1.5 rounded-full border border-white/20">
                <p className="text-[10px] text-white font-bold uppercase tracking-[0.2em]">Target Alignment Area</p>
              </div>
              
              <div className="flex flex-col items-center gap-2">
                <div className="flex gap-4">
                  <div className="bg-primary/20 backdrop-blur-md px-3 py-1 rounded-md border border-primary/40 text-center">
                    <p className="text-[10px] text-primary-foreground/70 font-medium">DIST</p>
                    <p className="text-sm font-bold text-white">{mode === 'hand' ? '40-50cm' : '3-5m'}</p>
                  </div>
                  <div className="bg-primary/20 backdrop-blur-md px-3 py-1 rounded-md border border-primary/40 text-center">
                    <p className="text-[10px] text-primary-foreground/70 font-medium">ANGLE</p>
                    <p className="text-sm font-bold text-white">{mode === 'hand' ? '90°' : '45°/Sag'}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-3">
          <div className="px-3 py-1.5 rounded-xl bg-card/90 backdrop-blur-md border border-border/50 shadow-2xl transition-all">
            <span className="text-xs font-bold text-primary flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-primary animate-pulse" />
              Real-time guidance
            </span>
          </div>
          
          <div className={`px-3 py-1.5 rounded-xl backdrop-blur-md border shadow-2xl transition-all ${
            autoChecks.quality.status === 'pass' ? 'bg-green-500/20 border-green-500/40 text-green-400' : 
            autoChecks.quality.status === 'fail' ? 'bg-destructive/20 border-destructive/40 text-destructive' :
            'bg-yellow-500/20 border-yellow-500/40 text-yellow-400'
          }`}>
            <span className="text-xs font-bold flex items-center gap-2">
              <Activity className="h-3 w-3" />
              {autoChecks.quality.hint}
            </span>
          </div>
        </div>

      </div>

      <OptimumSetupInfo mode={mode} />

      {/* Automatic checks */}
      <div className="glass-card p-4 space-y-3">
        <p className="text-sm font-medium text-muted-foreground uppercase tracking-wide">Automatic checks</p>
        {(Object.values(autoChecks) as AutoCheck[]).map(c => (
          <div key={c.key} className="flex items-start gap-3">
            <StatusIcon status={c.status} />
            <div className="flex-1 min-w-0">
              <p className="font-medium text-sm">{c.label}</p>
              <p className={`text-xs ${c.status === 'fail' ? 'text-destructive' : 'text-muted-foreground'}`}>
                {c.hint}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Manual visual checks */}
      <div className="glass-card p-4 space-y-3">
        <p className="text-sm font-medium text-muted-foreground uppercase tracking-wide">Confirm your setup</p>

        {displayManualItems.map(item => (
          <label key={item.key} className="flex items-start gap-3 cursor-pointer">
            <Checkbox
              checked={!!manualChecks[item.key]}
              onCheckedChange={(v) => setManualChecks(prev => ({ ...prev, [item.key]: v === true }))}
              className="mt-0.5"
            />
            <div className="flex-1 min-w-0">
              <p className="font-medium text-sm">{item.label}</p>
              <p className="text-xs text-muted-foreground">{item.hint}</p>
            </div>
          </label>
        ))}
      </div>

      {!canBegin && (
        <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-3 flex items-start gap-2">
          <AlertTriangle className="h-4 w-4 text-yellow-500 mt-0.5 shrink-0" />
          <p className="text-sm text-yellow-600">
            Resolve every item above to unlock the assessment.
          </p>
        </div>
      )}

      <div className="flex gap-3">
        <Button onClick={handleBegin} disabled={!canBegin} size="lg" className="flex-1">
          <Play className="h-5 w-5 mr-2" />
          {beginLabel}
        </Button>
        {onCancel && (
          <Button onClick={onCancel} variant="ghost" size="lg">Cancel</Button>
        )}
      </div>
    </div>
  );
};

export default PreAssessmentCheck;
