import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Cpu, Download, Trash2 } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { Toaster } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import { AppShell, StatusBadge, TypeBadge } from "@/components/app-shell";
import { supabase } from "@/integrations/supabase/client";
import { deleteSessionAndVideo, getSignedVideoUrl } from "@/lib/cloud-sessions";
import { downloadBlob, formatBytes, formatDuration, synthesizeMetrics } from "@/lib/sessions";
import { toast } from "sonner";
import PoseAnalyzer from "@/components/pose-analyzer";

export const Route = createFileRoute("/_authenticated/sessions/$sessionId")({
  head: () => ({ meta: [{ title: "Session · Motiontrace" }] }),
  component: SessionDetail,
});

function SessionDetail() {
  const { sessionId } = Route.useParams();
  const qc = useQueryClient();
  const [videoUrl, setVideoUrl] = useState<string | null>(null);

  const sessionQuery = useQuery({
    queryKey: ["session", sessionId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sessions")
        .select("*, patients(id, full_name)")
        .eq("id", sessionId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const s = sessionQuery.data;

  useEffect(() => {
    let revoked = false;
    if (s?.video_path) {
      getSignedVideoUrl(s.video_path, 3600).then((u) => {
        if (!revoked) setVideoUrl(u);
      }).catch(() => {});
    }
    return () => { revoked = true; };
  }, [s?.video_path]);

  const analyze = useMutation({
    mutationFn: async () => {
      if (!s) return;
      await supabase.from("sessions").update({ status: "processing" }).eq("id", s.id);
      qc.invalidateQueries({ queryKey: ["session", sessionId] });
      // Simulated processing — swap for a call to your FreeMoCap API later
      await new Promise((r) => setTimeout(r, 1400));
      const metrics = synthesizeMetrics(s.type as "gait" | "hand", s.duration_ms);
      const { error } = await supabase
        .from("sessions")
        .update({ status: "analyzed", metrics: metrics as never })
        .eq("id", s.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["session", sessionId] });
      qc.invalidateQueries({ queryKey: ["sessions"] });
      toast.success("Analysis complete");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Analysis failed"),
  });

  async function onDownloadVideo() {
    if (!s?.video_path) return;
    try {
      const url = await getSignedVideoUrl(s.video_path);
      const a = document.createElement("a");
      a.href = url;
      a.download = s.video_path.split("/").pop() ?? `${s.id}.webm`;
      document.body.appendChild(a); a.click(); a.remove();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Download failed"); }
  }

  function onDownloadMetrics() {
    if (!s?.metrics) return toast.error("No metrics yet");
    downloadBlob(new Blob([JSON.stringify(s.metrics, null, 2)], { type: "application/json" }), `session_${s.id}_metrics.json`);
  }

  async function onDelete() {
    if (!s || !confirm("Delete this session and its recording?")) return;
    try {
      await deleteSessionAndVideo(s.id, s.video_path);
      qc.invalidateQueries({ queryKey: ["sessions"] });
      window.history.back();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Delete failed"); }
  }

  if (sessionQuery.isLoading) {
    return <AppShell><div className="mx-auto max-w-6xl p-6 text-muted-foreground">Loading…</div></AppShell>;
  }
  if (!s) {
    return <AppShell><div className="mx-auto max-w-6xl p-6 text-muted-foreground">Session not found.</div></AppShell>;
  }

  const patient = (s.patients as { id?: string; full_name?: string } | null) ?? null;
  const metrics = (s.metrics ?? null) as Record<string, unknown> | null;

  return (
    <AppShell>
      <Toaster theme="dark" position="top-right" />
      <div className="mx-auto max-w-6xl px-4 py-6">
        <Link to="/dashboard" className="mb-4 inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-3 w-3" /> Back
        </Link>

        <header className="mb-6 flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <TypeBadge type={s.type as "gait" | "hand"} />
              <StatusBadge status={s.status} />
              {patient && (
                <Link to="/patients/$patientId" params={{ patientId: patient.id! }} className="text-sm font-medium hover:underline">
                  {patient.full_name}
                </Link>
              )}
            </div>
            <h1 className="text-2xl font-semibold tracking-tight">{s.task}</h1>
            <p className="mt-1 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
              {formatDuration(s.duration_ms)} · {formatBytes(Number(s.size_bytes))} · {s.width}×{s.height}@{s.frame_rate}fps · {new Date(s.created_at).toLocaleString()}
            </p>
            {s.notes && <p className="mt-3 max-w-2xl text-sm text-muted-foreground">{s.notes}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            {s.status !== "processing" && (
              <Button onClick={() => analyze.mutate()} disabled={analyze.isPending}>
                <Cpu className="mr-2 h-4 w-4" /> {s.status === "analyzed" ? "Re-analyze" : "Analyze"}
              </Button>
            )}
            <Button onClick={onDownloadVideo} variant="secondary"><Download className="mr-2 h-4 w-4" /> Video</Button>
            <Button onClick={onDownloadMetrics} variant="ghost" disabled={!metrics}><Download className="mr-2 h-4 w-4" /> JSON</Button>
            <Button onClick={onDelete} variant="ghost" className="text-destructive hover:text-destructive"><Trash2 className="mr-2 h-4 w-4" /> Delete</Button>
          </div>
        </header>

        <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          <section className="space-y-4">
            <div className="overflow-hidden rounded-lg border border-border bg-card">
              <div className="aspect-video w-full bg-black">
                {videoUrl ? (
                  <video src={videoUrl} controls playsInline className="h-full w-full object-contain" />
                ) : (
                  <div className="flex h-full items-center justify-center font-mono text-xs uppercase tracking-widest text-muted-foreground">
                    Loading video…
                  </div>
                )}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-card p-4">
              <h3 className="mb-3 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                In-browser 3D pose
              </h3>
              <PoseAnalyzer videoUrl={videoUrl} sessionId={s.id} />
            </div>
          </section>

          <section>
            <h2 className="mb-3 text-lg font-semibold tracking-tight">Metrics</h2>
            {!metrics ? (
              <div className="rounded-lg border border-dashed border-border bg-card p-6 text-center text-sm text-muted-foreground">
                {s.status === "processing"
                  ? "Processing…"
                  : "No metrics yet — run analysis to extract motion data."}
              </div>
            ) : (
              <MetricsView type={s.type as "gait" | "hand"} metrics={metrics} />
            )}
          </section>
        </div>
      </div>
    </AppShell>
  );
}

function MetricsView({ type, metrics }: { type: "gait" | "hand"; metrics: Record<string, unknown> }) {
  const seriesKey = type === "gait" ? "vertical_com_series" : "finger_distance_series";
  const series = (metrics[seriesKey] as Array<Record<string, number>> | undefined) ?? [];
  const lineKeys = type === "gait" ? ["left", "right"] : ["thumb", "index"];

  const cards =
    type === "gait"
      ? [
          { label: "Cadence", value: `${metrics.cadence_spm} spm` },
          { label: "Stride length", value: `${metrics.stride_length_m} m` },
          { label: "Step width", value: `${metrics.step_width_m} m` },
          { label: "Gait speed", value: `${metrics.gait_speed_mps} m/s` },
          { label: "Sway", value: `${metrics.sway_cm} cm` },
          { label: "Symmetry", value: `${metrics.symmetry_index}` },
        ]
      : [
          { label: "Tap rate", value: `${metrics.tap_rate_hz} Hz` },
          { label: "Range of motion", value: `${metrics.range_of_motion_deg}°` },
          { label: "Tremor", value: `${metrics.tremor_amplitude_mm} mm` },
          { label: "Pinch force", value: `${metrics.pinch_force_n} N` },
          { label: "Symmetry", value: `${metrics.symmetry_index}` },
        ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {cards.map((c) => (
          <div key={c.label} className="rounded-md border border-border bg-card p-3">
            <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">{c.label}</p>
            <p className="mt-1 text-lg font-semibold tracking-tight">{c.value}</p>
          </div>
        ))}
      </div>

      {type === "gait" && Boolean(metrics.joint_angles_deg) && (
        <div className="rounded-lg border border-border bg-card p-4">
          <p className="mb-2 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Joint angles (°)</p>
          <div className="grid grid-cols-3 gap-3 text-sm">
            {Object.entries(metrics.joint_angles_deg as Record<string, number>).map(([k, v]) => (
              <div key={k}>
                <p className="text-muted-foreground">{k.replace(/_/g, " ")}</p>
                <p className="font-semibold">{v}°</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {series.length > 0 && (
        <div className="rounded-lg border border-border bg-card p-3">
          <p className="mb-2 px-1 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            {type === "gait" ? "Vertical CoM (L/R)" : "Finger distance (thumb/index)"}
          </p>
          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={series} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="t" tick={{ fill: "var(--muted-foreground)", fontSize: 10 }} />
                <YAxis tick={{ fill: "var(--muted-foreground)", fontSize: 10 }} />
                <Tooltip
                  contentStyle={{
                    background: "var(--card)",
                    border: "1px solid var(--border)",
                    borderRadius: 6,
                    fontSize: 12,
                  }}
                />
                <Line type="monotone" dataKey={lineKeys[0]} stroke="var(--primary)" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey={lineKeys[1]} stroke="var(--accent)" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
        // demo metrics generator — wire a FreeMoCap HTTP backend to replace
      </p>
    </div>
  );
}
