import { useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Activity, Camera, CircleStop, Download, Hand, Loader2, Play, RefreshCw, Trash2, Video } from "lucide-react";
import {
  deleteSession,
  downloadBlob,
  formatBytes,
  formatDuration,
  getSessionBlob,
  listSessions,
  metasToCSV,
  saveSession,
  type SessionMeta,
  type TrackingType,
} from "@/lib/sessions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Motiontrace — Gait & Hand Movement Capture" },
      {
        name: "description",
        content:
          "Research-grade phone camera recorder for gait and hand movement sessions. Capture, annotate, and export raw video data.",
      },
      { property: "og:title", content: "Motiontrace — Gait & Hand Movement Capture" },
      {
        property: "og:description",
        content: "Capture and export gait and hand movement video sessions for research.",
      },
    ],
  }),
  component: Index,
});

const GAIT_TASKS = ["10-meter walk", "Timed up & go", "Tandem walk", "Free walking", "Turn test"];
const HAND_TASKS = ["Finger tapping", "Hand open/close", "Pronation/supination", "Pinch grip", "Reach & grasp"];

function Index() {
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
  const [participantId, setParticipantId] = useState("P001");
  const [notes, setNotes] = useState("");
  const [sessions, setSessions] = useState<SessionMeta[]>([]);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setSessions(await listSessions());
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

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
    if (!streamRef.current) {
      toast.error("Start the camera first.");
      return;
    }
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
      const meta: SessionMeta = {
        id: crypto.randomUUID(),
        participantId: participantId.trim() || "anonymous",
        type,
        task,
        notes: notes.trim(),
        durationMs,
        sizeBytes: blob.size,
        mimeType: blob.type,
        createdAt: Date.now(),
        facingMode,
        width: s?.width ?? 0,
        height: s?.height ?? 0,
        frameRate: Math.round(s?.frameRate ?? 0),
      };
      setBusy(true);
      try {
        await saveSession(meta, blob);
        toast.success(`Session saved · ${formatDuration(durationMs)} · ${formatBytes(blob.size)}`);
        setNotes("");
        await refresh();
      } catch (err) {
        console.error(err);
        toast.error("Failed to save session.");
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
  }, [facingMode, notes, participantId, refresh, task, type]);

  const stopRecording = useCallback(() => {
    recorderRef.current?.stop();
    recorderRef.current = null;
    setRecording(false);
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const onDownload = useCallback(async (m: SessionMeta) => {
    const blob = await getSessionBlob(m.id);
    if (!blob) return toast.error("Recording missing.");
    const ext = blob.type.includes("mp4") ? "mp4" : "webm";
    downloadBlob(blob, `${m.participantId}_${m.type}_${m.task.replace(/\s+/g, "-")}_${m.id.slice(0, 8)}.${ext}`);
  }, []);

  const onDelete = useCallback(
    async (id: string) => {
      await deleteSession(id);
      await refresh();
      toast.success("Session deleted.");
    },
    [refresh],
  );

  const exportCSV = useCallback(() => {
    if (sessions.length === 0) return toast.error("No sessions to export.");
    const csv = metasToCSV(sessions);
    downloadBlob(new Blob([csv], { type: "text/csv" }), `motiontrace_sessions_${Date.now()}.csv`);
  }, [sessions]);

  const exportJSON = useCallback(() => {
    if (sessions.length === 0) return toast.error("No sessions to export.");
    downloadBlob(
      new Blob([JSON.stringify(sessions, null, 2)], { type: "application/json" }),
      `motiontrace_sessions_${Date.now()}.json`,
    );
  }, [sessions]);

  const totalBytes = sessions.reduce((a, s) => a + s.sizeBytes, 0);
  const totalDur = sessions.reduce((a, s) => a + s.durationMs, 0);
  const tasks = type === "gait" ? GAIT_TASKS : HAND_TASKS;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Toaster theme="dark" position="top-right" />
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Activity className="h-5 w-5" strokeWidth={2.5} />
            </div>
            <div>
              <h1 className="font-mono text-sm font-semibold tracking-tight">MOTIONTRACE</h1>
              <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                Gait & hand capture · research build
              </p>
            </div>
          </div>
          <div className="hidden font-mono text-[10px] uppercase tracking-widest text-muted-foreground sm:flex sm:gap-4">
            <span>Sessions: <span className="text-foreground">{sessions.length}</span></span>
            <span>Storage: <span className="text-foreground">{formatBytes(totalBytes)}</span></span>
            <span>Time: <span className="text-foreground">{formatDuration(totalDur)}</span></span>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[1.4fr_1fr]">
        {/* Capture panel */}
        <section className="space-y-4">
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
              {/* HUD overlay */}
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
                {/* crosshair grid */}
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
                    <Play className="mr-2 h-4 w-4" /> Record
                  </Button>
                ) : (
                  <Button onClick={stopRecording} variant="default">
                    <CircleStop className="mr-2 h-4 w-4" /> Stop · {formatDuration(elapsed)}
                  </Button>
                )}
              </div>
            </div>
          </div>

          {/* Session metadata form */}
          <div className="rounded-lg border border-border bg-card p-4">
            <h2 className="mb-3 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
              Session metadata
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pid" className="font-mono text-[10px] uppercase tracking-widest">
                  Participant ID
                </Label>
                <Input
                  id="pid"
                  value={participantId}
                  onChange={(e) => setParticipantId(e.target.value)}
                  disabled={recording}
                  className="font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="font-mono text-[10px] uppercase tracking-widest">Tracking type</Label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setType("gait")}
                    disabled={recording}
                    className={`flex items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm transition ${
                      type === "gait"
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-secondary text-secondary-foreground hover:bg-muted"
                    }`}
                  >
                    <Video className="h-4 w-4" /> Gait
                  </button>
                  <button
                    type="button"
                    onClick={() => setType("hand")}
                    disabled={recording}
                    className={`flex items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm transition ${
                      type === "hand"
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-secondary text-secondary-foreground hover:bg-muted"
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
        </section>

        {/* Sessions list */}
        <section className="space-y-4">
          <div className="rounded-lg border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border p-3">
              <h2 className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                Recorded sessions
              </h2>
              <div className="flex gap-1">
                <Button onClick={exportCSV} variant="ghost" size="sm">
                  <Download className="mr-1.5 h-3.5 w-3.5" /> CSV
                </Button>
                <Button onClick={exportJSON} variant="ghost" size="sm">
                  <Download className="mr-1.5 h-3.5 w-3.5" /> JSON
                </Button>
              </div>
            </div>
            <div className="max-h-[640px] overflow-y-auto">
              {busy && (
                <div className="flex items-center gap-2 border-b border-border p-3 text-xs text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving…
                </div>
              )}
              {sessions.length === 0 && !busy ? (
                <div className="p-8 text-center font-mono text-xs uppercase tracking-widest text-muted-foreground">
                  No sessions yet
                </div>
              ) : (
                <ul className="divide-y divide-border">
                  {sessions.map((s) => (
                    <li key={s.id} className="p-3 transition hover:bg-muted/30">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-flex h-5 items-center rounded px-1.5 font-mono text-[10px] uppercase tracking-widest ${
                                s.type === "gait"
                                  ? "bg-primary/15 text-primary"
                                  : "bg-accent/15 text-accent"
                              }`}
                            >
                              {s.type}
                            </span>
                            <span className="truncate font-mono text-xs text-foreground">{s.participantId}</span>
                            <span className="truncate text-xs text-muted-foreground">· {s.task}</span>
                          </div>
                          <div className="mt-1 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                            {formatDuration(s.durationMs)} · {formatBytes(s.sizeBytes)} · {s.width}×{s.height}@{s.frameRate}fps
                          </div>
                          <div className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                            {new Date(s.createdAt).toLocaleString()}
                          </div>
                          {s.notes && (
                            <p className="mt-1.5 line-clamp-2 text-xs text-muted-foreground">{s.notes}</p>
                          )}
                        </div>
                        <div className="flex flex-col gap-1">
                          <Button onClick={() => onDownload(s)} variant="ghost" size="icon" className="h-7 w-7">
                            <Download className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            onClick={() => onDelete(s.id)}
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-destructive hover:text-destructive"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="rounded-lg border border-border bg-card p-4 font-mono text-[11px] leading-relaxed text-muted-foreground">
            <p className="mb-2 text-[10px] uppercase tracking-widest text-foreground">// notes</p>
            <p>
              Recordings stay on this device (IndexedDB). Export raw video and session metadata for offline
              analysis. Allow camera access when prompted. Rear camera recommended for gait, front for hand.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
