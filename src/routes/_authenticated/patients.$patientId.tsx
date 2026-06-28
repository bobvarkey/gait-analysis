import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { Toaster } from "@/components/ui/sonner";
import { AppShell, StatusBadge, TypeBadge } from "@/components/app-shell";
import { CapturePanel } from "@/components/capture-panel";
import { supabase } from "@/integrations/supabase/client";
import { formatBytes, formatDuration } from "@/lib/sessions";

export const Route = createFileRoute("/_authenticated/patients/$patientId")({
  head: () => ({ meta: [{ title: "Patient · Motiontrace" }] }),
  component: PatientDetail,
});

function PatientDetail() {
  const { patientId } = Route.useParams();

  const patientQuery = useQuery({
    queryKey: ["patient", patientId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("patients")
        .select("id, full_name, mrn, dob, sex, notes")
        .eq("id", patientId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const sessionsQuery = useQuery({
    queryKey: ["patient-sessions", patientId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sessions")
        .select("id, type, task, status, duration_ms, size_bytes, created_at, width, height, frame_rate")
        .eq("patient_id", patientId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const p = patientQuery.data;
  const sessions = sessionsQuery.data ?? [];

  return (
    <AppShell active="patients">
      <Toaster theme="dark" position="top-right" />
      <div className="mx-auto max-w-6xl px-4 py-6">
        <Link to="/patients" className="mb-4 inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-3 w-3" /> All patients
        </Link>
        {!p ? (
          <div className="rounded-lg border border-border bg-card p-8 text-center text-muted-foreground">
            {patientQuery.isLoading ? "Loading…" : "Patient not found."}
          </div>
        ) : (
          <>
            <header className="mb-6">
              <h1 className="text-2xl font-semibold tracking-tight">{p.full_name}</h1>
              <p className="mt-1 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                {p.mrn ? `MRN ${p.mrn} · ` : ""}{p.sex ? `${p.sex} · ` : ""}{p.dob ?? ""}
              </p>
              {p.notes && <p className="mt-3 max-w-2xl text-sm text-muted-foreground">{p.notes}</p>}
            </header>

            <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
              <section>
                <h2 className="mb-3 text-lg font-semibold tracking-tight">New session</h2>
                <CapturePanel patients={[{ id: p.id, full_name: p.full_name }]} defaultPatientId={p.id} />
              </section>

              <section>
                <h2 className="mb-3 text-lg font-semibold tracking-tight">Session history</h2>
                <div className="overflow-hidden rounded-lg border border-border bg-card">
                  {sessions.length === 0 ? (
                    <div className="p-8 text-center font-mono text-xs uppercase tracking-widest text-muted-foreground">
                      No sessions yet
                    </div>
                  ) : (
                    <ul className="divide-y divide-border">
                      {sessions.map((s) => (
                        <li key={s.id}>
                          <Link
                            to="/sessions/$sessionId"
                            params={{ sessionId: s.id }}
                            className="flex items-start gap-2 p-3 transition hover:bg-muted/30"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <TypeBadge type={s.type as "gait" | "hand"} />
                                <StatusBadge status={s.status} />
                                <span className="truncate text-xs text-muted-foreground">{s.task}</span>
                              </div>
                              <div className="mt-1 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                                {formatDuration(s.duration_ms)} · {formatBytes(Number(s.size_bytes))} · {new Date(s.created_at).toLocaleString()}
                              </div>
                            </div>
                            <ChevronRight className="mt-1 h-4 w-4 text-muted-foreground" />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
