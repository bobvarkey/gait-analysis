import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Users } from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AppShell } from "@/components/app-shell";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/patients")({
  head: () => ({ meta: [{ title: "Patients · Motiontrace" }] }),
  component: PatientsList,
});

const patientSchema = z.object({
  full_name: z.string().trim().min(1, "Name required").max(120),
  mrn: z.string().trim().max(60).optional().or(z.literal("")),
  dob: z.string().optional().or(z.literal("")),
  sex: z.string().max(20).optional().or(z.literal("")),
  notes: z.string().max(2000).optional().or(z.literal("")),
});

function PatientsList() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);

  const { data: patients = [], isLoading } = useQuery({
    queryKey: ["patients", "with-counts"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("patients")
        .select("id, full_name, mrn, dob, sex, created_at, sessions(count)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const create = useMutation({
    mutationFn: async (input: z.infer<typeof patientSchema>) => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("Not signed in");
      const { error } = await supabase.from("patients").insert({
        clinician_id: u.user.id,
        full_name: input.full_name,
        mrn: input.mrn || null,
        dob: input.dob || null,
        sex: input.sex || null,
        notes: input.notes || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["patients"] });
      setOpen(false);
      toast.success("Patient added");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed"),
  });

  return (
    <AppShell active="patients">
      <Toaster theme="dark" position="top-right" />
      <div className="mx-auto max-w-6xl px-4 py-6">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Patients</h1>
            <p className="text-sm text-muted-foreground">Manage participants and view their sessions.</p>
          </div>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button><Plus className="mr-2 h-4 w-4" /> New patient</Button>
            </DialogTrigger>
            <DialogContent>
              <PatientForm onSubmit={(v) => create.mutate(v)} busy={create.isPending} />
            </DialogContent>
          </Dialog>
        </div>

        <div className="overflow-hidden rounded-lg border border-border bg-card">
          {isLoading ? (
            <div className="p-6 text-center font-mono text-xs uppercase tracking-widest text-muted-foreground">Loading…</div>
          ) : patients.length === 0 ? (
            <div className="flex flex-col items-center gap-3 p-12 text-center text-muted-foreground">
              <Users className="h-10 w-10 opacity-50" />
              <p className="font-mono text-xs uppercase tracking-widest">No patients yet</p>
              <Button onClick={() => setOpen(true)} variant="secondary" size="sm">
                <Plus className="mr-2 h-4 w-4" /> Add the first patient
              </Button>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {patients.map((p) => {
                const count = Array.isArray(p.sessions) && p.sessions[0]
                  ? (p.sessions[0] as { count: number }).count
                  : 0;
                return (
                  <li key={p.id}>
                    <Link
                      to="/patients/$patientId"
                      params={{ patientId: p.id }}
                      className="flex items-center justify-between gap-3 p-4 transition hover:bg-muted/30"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">{p.full_name}</p>
                        <p className="mt-0.5 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                          {p.mrn ? `MRN ${p.mrn} · ` : ""}{p.sex ? `${p.sex} · ` : ""}{p.dob ?? ""}
                        </p>
                      </div>
                      <div className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                        {count} session{count === 1 ? "" : "s"}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </AppShell>
  );
}

function PatientForm({ onSubmit, busy }: { onSubmit: (v: z.infer<typeof patientSchema>) => void; busy: boolean }) {
  const [v, setV] = useState({ full_name: "", mrn: "", dob: "", sex: "", notes: "" });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const parsed = patientSchema.safeParse(v);
        if (!parsed.success) return toast.error(parsed.error.issues[0]?.message ?? "Invalid");
        onSubmit(parsed.data);
      }}
      className="space-y-3"
    >
      <DialogHeader>
        <DialogTitle>New patient</DialogTitle>
      </DialogHeader>
      <div className="space-y-1.5">
        <Label className="font-mono text-[10px] uppercase tracking-widest">Full name</Label>
        <Input required value={v.full_name} onChange={(e) => setV({ ...v, full_name: e.target.value })} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label className="font-mono text-[10px] uppercase tracking-widest">MRN</Label>
          <Input value={v.mrn} onChange={(e) => setV({ ...v, mrn: e.target.value })} />
        </div>
        <div className="space-y-1.5">
          <Label className="font-mono text-[10px] uppercase tracking-widest">Sex</Label>
          <Input value={v.sex} onChange={(e) => setV({ ...v, sex: e.target.value })} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label className="font-mono text-[10px] uppercase tracking-widest">Date of birth</Label>
        <Input type="date" value={v.dob} onChange={(e) => setV({ ...v, dob: e.target.value })} />
      </div>
      <div className="space-y-1.5">
        <Label className="font-mono text-[10px] uppercase tracking-widest">Notes</Label>
        <Textarea rows={3} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} />
      </div>
      <DialogFooter>
        <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save patient"}</Button>
      </DialogFooter>
    </form>
  );
}
