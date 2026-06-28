import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Camera, CircleStop, Hand, Play, RefreshCw, Video } from "lucide-react";
import { toast } from "sonner";
import {
  formatDuration,
  formatBytes,
  GAIT_TASKS,
  HAND_TASKS,
  type TrackingType,
} from "@/lib/sessions";
import { uploadAndCreateSession } from "@/lib/cloud-sessions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export interface PatientOption {
  id: string;
  full_name: string;
}

export function CapturePanel({
  patients,
  defaultPatientId = null,
  onSaved,
}: {
  patients: PatientOption[];
  defaultPatientId?: string | null;
  onSaved?: (sessionId: string) => void;
}) {
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startTimeRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);

  const [cameraOn, setCameraOn] = useState(false);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("environment");
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [type, setType] = useState<TrackingType>("gait");
  const [task, setTask] = useState(GAIT_TASKS[0]);
  const [patientId, setPatientId] = useState<string | null>(defaultPatientId);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setTask(type === "gait" ? GAIT_TASKS[0] : HAND_TASKS[0]);
  }, [type]);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraOn(false);
  }, []);

  const startCamera = useCallback(async () => {
    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraOn(true);
    } catch (e) {
      console.error(e);
      toast.error("Camera access denied or unavailable.");
    }
  }, [facingMode, stopCamera]);

  useEffect(() => {
    return () => {
      stopCamera();
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [stopCamera]);

  const startRecording = useCallback(() => {
    if (!streamRef.current) return toast.error("Start the camera first.");
    const mimeCandidates = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
    const rec = new MediaRecorder(streamRef.current, mimeType ? { mimeType } : undefined);
    chunksRef.current = [];
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    rec.onstop = async () => {
      const blob = new Blob(chunksRef.current, { type: rec.mimeType || "video/webm" });
      const durationMs = Date.now() - startTimeRef.current;
      const track = streamRef.current?.getVideoTracks()[0];
      const s = track?.getSettings();
      setBusy(true);
      try {
        const id = await uploadAndCreateSession({
          blob,
          type,
          task,
          notes: notes.trim(),
          durationMs,
          width: s?.width ?? 0,
          height: s?.height ?? 0,
          frameRate: Math.round(s?.frameRate ?? 0),
          patientId,
        });
        toast.success(`Saved · ${formatDuration(durationMs)} · ${formatBytes(blob.size)}`);
        setNotes("");
        if (onSaved) onSaved(id);
        else navigate({ to: "/sessions/$sessionId", params: { sessionId: id } });
      } catch (err) {
        console.error(err);
        toast.error(err instanceof Error ? err.message : "Upload failed");
      } finally {
        setBusy(false);
      }
    };
    recorderRef.current = rec;
    startTimeRef.current = Date.now();
    setElapsed(0);
    rec.start(1000);
    setRecording(true);
    timerRef.current = window.setInterval(() => setElapsed(Date.now() - startTimeRef.current), 200);
  }, [navigate, notes, onSaved, patientId, task, type]);

  const stopRecording = useCallback(() => {
    recorderRef.current?.stop();
    recorderRef.current = null;
    setRecording(false);
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const tasks = type === "gait" ? GAIT_TASKS : HAND_TASKS;

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="relative aspect-video w-full bg-black">
          <video
            ref={videoRef}
            playsInline
            muted
            className="h-full w-full object-cover"
            style={{ transform: facingMode === "user" ? "scaleX(-1)" : "none" }}
          />
          {!cameraOn && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-muted-foreground">
              <Camera className="h-10 w-10 opacity-50" />
              <p className="font-mono text-xs uppercase tracking-widest">Camera idle</p>
            </div>
          )}
          <div className="pointer-events-none absolute inset-0 p-3">
            <div className="flex items-start justify-between font-mono text-[10px] uppercase tracking-widest text-white/80">
              <div className="rounded bg-black/50 px-2 py-1 backdrop-blur">
                {type === "gait" ? "GAIT" : "HAND"} · {task}
              </div>
              {recording && (
                <div className="flex items-center gap-2 rounded bg-destructive/90 px-2 py-1 text-destructive-foreground">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
                  REC {formatDuration(elapsed)}
                </div>
              )}
            </div>
            <svg className="absolute inset-0 h-full w-full opacity-20" preserveAspectRatio="none">
              <line x1="33.33%" y1="0" x2="33.33%" y2="100%" stroke="white" strokeWidth="0.5" />
              <line x1="66.66%" y1="0" x2="66.66%" y2="100%" stroke="white" strokeWidth="0.5" />
              <line x1="0" y1="33.33%" x2="100%" y2="33.33%" stroke="white" strokeWidth="0.5" />
              <line x1="0" y1="66.66%" x2="100%" y2="66.66%" stroke="white" strokeWidth="0.5" />
            </svg>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-card p-3">
          <div className="flex flex-wrap gap-2">
            {!cameraOn ? (
              <Button onClick={startCamera} variant="secondary" size="sm">
                <Camera className="mr-2 h-4 w-4" /> Start camera
              </Button>
            ) : (
              <Button onClick={stopCamera} variant="secondary" size="sm" disabled={recording}>
                <CircleStop className="mr-2 h-4 w-4" /> Stop camera
              </Button>
            )}
            <Button
              onClick={() => {
                const next = facingMode === "user" ? "environment" : "user";
                setFacingMode(next);
                if (cameraOn) setTimeout(() => startCamera(), 0);
              }}
              variant="ghost"
              size="sm"
              disabled={recording}
            >
              <RefreshCw className="mr-2 h-4 w-4" /> Flip
            </Button>
          </div>
          <div className="flex gap-2">
            {!recording ? (
              <Button
                onClick={startRecording}
                disabled={!cameraOn || busy}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                <Play className="mr-2 h-4 w-4" /> {busy ? "Uploading…" : "Record"}
              </Button>
            ) : (
              <Button onClick={stopRecording}>
                <CircleStop className="mr-2 h-4 w-4" /> Stop · {formatDuration(elapsed)}
              </Button>
            )}
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-border bg-card p-4">
        <h2 className="mb-3 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
          Session metadata
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label className="font-mono text-[10px] uppercase tracking-widest">Patient</Label>
            <Select
              value={patientId ?? "__none"}
              onValueChange={(v) => setPatientId(v === "__none" ? null : v)}
              disabled={recording}
            >
              <SelectTrigger>
                <SelectValue placeholder="Unassigned" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none">Unassigned</SelectItem>
                {patients.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.full_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="font-mono text-[10px] uppercase tracking-widest">Tracking type</Label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setType("gait")}
                disabled={recording}
                className={`flex items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm transition ${
                  type === "gait" ? "border-primary bg-primary/10 text-primary" : "border-border bg-secondary text-secondary-foreground hover:bg-muted"
                }`}
              >
                <Video className="h-4 w-4" /> Gait
              </button>
              <button
                type="button"
                onClick={() => setType("hand")}
                disabled={recording}
                className={`flex items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm transition ${
                  type === "hand" ? "border-primary bg-primary/10 text-primary" : "border-border bg-secondary text-secondary-foreground hover:bg-muted"
                }`}
              >
                <Hand className="h-4 w-4" /> Hand
              </button>
            </div>
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label className="font-mono text-[10px] uppercase tracking-widest">Task protocol</Label>
            <Select value={task} onValueChange={setTask} disabled={recording}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {tasks.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="notes" className="font-mono text-[10px] uppercase tracking-widest">
              Notes
            </Label>
            <Textarea
              id="notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Observations, conditions, deviations…"
              rows={3}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
