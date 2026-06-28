import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Play, Square } from "lucide-react";
import { extractMotionFromVideo, type MotionData } from "@/lib/pose-detection";
import Motion3DViewer from "./motion-3d-viewer";

interface Props {
  videoUrl: string | null;
  sessionId?: string;
}

export default function PoseAnalyzer({ videoUrl, sessionId }: Props) {
  const [motion, setMotion] = useState<MotionData | null>(null);
  const [progress, setProgress] = useState(0);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fps, setFps] = useState(10);
  const cancelRef = useRef(false);

  useEffect(() => () => { cancelRef.current = true; }, []);

  async function run() {
    if (!videoUrl) return;
    setError(null);
    setMotion(null);
    setProgress(0);
    setRunning(true);
    cancelRef.current = false;
    try {
      const data = await extractMotionFromVideo(videoUrl, {
        targetFps: fps,
        sessionId,
        onProgress: (p) => {
          if (cancelRef.current) return;
          setProgress(p);
        },
      });
      if (!cancelRef.current) setMotion(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Pose extraction failed");
    } finally {
      setRunning(false);
    }
  }

  function stop() {
    cancelRef.current = true;
    setRunning(false);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {!running ? (
          <Button onClick={run} disabled={!videoUrl} size="sm">
            <Play className="mr-2 h-3.5 w-3.5" /> Run pose detection
          </Button>
        ) : (
          <Button onClick={stop} size="sm" variant="secondary">
            <Square className="mr-2 h-3.5 w-3.5" /> Stop
          </Button>
        )}
        <label className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
          Sample
          <select
            value={fps}
            disabled={running}
            onChange={(e) => setFps(parseInt(e.target.value))}
            className="rounded-md border border-border bg-card px-2 py-1 text-xs"
          >
            <option value={5}>5 fps</option>
            <option value={10}>10 fps</option>
            <option value={15}>15 fps</option>
            <option value={24}>24 fps</option>
          </select>
        </label>
        {running && (
          <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            {Math.round(progress * 100)}%
          </span>
        )}
        {error && <span className="text-xs text-destructive">{error}</span>}
      </div>

      {running && (
        <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
          <div className="h-full bg-primary transition-all" style={{ width: `${progress * 100}%` }} />
        </div>
      )}

      <Motion3DViewer motionData={motion} width={720} height={480} />

      <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
        Runs in your browser via TensorFlow.js (MoveNet) — no upload.
      </p>
    </div>
  );
}
