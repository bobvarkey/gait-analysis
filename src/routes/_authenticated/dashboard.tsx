import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Download, Trash2 } from "lucide-react";
import { Toaster } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import { AppShell, StatusBadge, TypeBadge } from "@/components/app-shell";
import { CapturePanel } from "@/components/capture-panel";
import { supabase } from "@/integrations/supabase/client";
import { deleteSessionAndVideo, getSignedVideoUrl } from "@/lib/cloud-sessions";
import { downloadBlob, formatBytes, formatDuration, metasToCSV } from "@/lib/sessions";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard · Motiontrace" },
      { name: "description", content: "Capture a new gait or hand movement session." },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const qc = useQueryClient();
  const patientsQuery = useQuery({
    queryKey: ["patients", "list"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("patients")
        .select("id, full_name")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const sessionsQuery = useQuery({
    queryKey: ["sessions", "recent"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sessions")
        .select("id, type, task, status, duration_ms, size_bytes, created_at, patient_id, video_path, notes, width, height, frame_rate, patients(full_name)")
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data ?? [];
    },
  });

  const sessions = sessionsQuery.data ?? [];

  async function onDownload(id: string, path: string | null) {
    if (!path) return toast.error("No video file");
    try {
      const url = await getSignedVideoUrl(path);
      const a = document.createElement("a");
      a.href = url;
      a.download = path.split("/").pop() ?? `${id}.webm`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Download failed");
    }
  }

  async function onDelete(id: string, path: string | null) {
    if (!confirm("Delete this session and its recording?")) return;
    try {
      await deleteSessionAndVideo(id, path);
      qc.invalidateQueries({ queryKey: ["sessions"] });
      toast.success("Session deleted");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Delete failed");
    }
  }

  function exportCSV() {
    if (sessions.length === 0) return toast.error("Nothing to export");
    const rows = sessions.map((s) => ({
      id: s.id,
      patient: (s.patients as { full_name?: string } | null)?.full_name ?? "",
      type: s.type,
      task: s.task,
      status: s.status,
      duration_ms: s.duration_ms,
      size_bytes: s.size_bytes,
      width: s.width,
      height: s.height,
      frame_rate: s.frame_rate,
      created_at: s.created_at,
      notes: s.notes ?? "",
    }));
    downloadBlob(new Blob([metasToCSV(rows)], { type: "text/csv" }), `motiontrace_sessions_${Date.now()}.csv`);
  }

  return (
    <AppShell active="dashboard">
      <Toaster theme="dark" position="top-right" />
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[1.4fr_1fr]">
        <section>
          <h1 className="mb-1 text-2xl font-semibold tracking-tight">Capture</h1>
          <p className="mb-4 text-sm text-muted-foreground">
            Record a new session. It uploads to your private workspace and opens for review.
          </p>
          <CapturePanel
            patients={patientsQuery.data ?? []}
            onSaved={() => {
              qc.invalidateQueries({ queryKey: ["sessions"] });
            }}
          />
        </section>

        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold tracking-tight">Recent sessions</h2>
            <Button onClick={exportCSV} variant="ghost" size="sm">
              <Download className="mr-1.5 h-3.5 w-3.5" /> CSV
            </Button>
          </div>
          <div className="overflow-hidden rounded-lg border border-border bg-card">
            {sessionsQuery.isLoading ? (
              <div className="p-6 text-center font-mono text-xs uppercase tracking-widest text-muted-foreground">
                Loading…
              </div>
            ) : sessions.length === 0 ? (
              <div className="p-8 text-center font-mono text-xs uppercase tracking-widest text-muted-foreground">
                No sessions yet — record one to begin
              </div>
            ) : (
              <ul className="max-h-[640px] divide-y divide-border overflow-y-auto">
                {sessions.map((s) => {
                  const patient = (s.patients as { full_name?: string } | null)?.full_name ?? "Unassigned";
                  return (
                    <li key={s.id} className="group p-3 transition hover:bg-muted/30">
                      <div className="flex items-start gap-2">
                        <Link to="/sessions/$sessionId" params={{ sessionId: s.id }} className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <TypeBadge type={s.type as "gait" | "hand"} />
                            <StatusBadge status={s.status} />
                            <span className="truncate text-sm font-medium text-foreground">{patient}</span>
                            <span className="truncate text-xs text-muted-foreground">· {s.task}</span>
                          </div>
                          <div className="mt-1 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                            {formatDuration(s.duration_ms)} · {formatBytes(Number(s.size_bytes))} · {s.width}×{s.height}@{s.frame_rate}fps
                          </div>
                          <div className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                            {new Date(s.created_at).toLocaleString()}
                          </div>
                        </Link>
                        <div className="flex flex-col gap-1">
                          <Button onClick={() => onDownload(s.id, s.video_path)} variant="ghost" size="icon" className="h-7 w-7">
                            <Download className="h-3.5 w-3.5" />
                          </Button>
                          <Button onClick={() => onDelete(s.id, s.video_path)} variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive">
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                          <Link to="/sessions/$sessionId" params={{ sessionId: s.id }} className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
                            <ChevronRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
