import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Activity, ArrowRight, Hand, LineChart, Lock, UserCircle, Video } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Motiontrace — Clinical Gait & Hand Movement Capture" },
      {
        name: "description",
        content:
          "Record gait and hand movement on any phone camera, manage patients, and review extracted motion metrics.",
      },
    ],
  }),
  component: Landing,
});

function Landing() {
  const navigate = useNavigate();
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [guestBusy, setGuestBusy] = useState(false);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session));
  }, []);

  async function continueAsGuest() {
    setGuestBusy(true);
    try {
      const { error } = await supabase.auth.signInAnonymously();
      if (error) throw error;
      navigate({ to: "/dashboard" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Guest sign-in failed");
    } finally {
      setGuestBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <Brand />
          <div className="flex items-center gap-2">
            {signedIn ? (
              <Button asChild size="sm">
                <Link to="/dashboard">Open dashboard <ArrowRight className="ml-1.5 h-4 w-4" /></Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm">
                  <Link to="/auth" search={{ mode: "signin" }}>Sign in</Link>
                </Button>
                <Button asChild size="sm">
                  <Link to="/auth" search={{ mode: "signup" }}>Get started</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-16">
        <section className="grid items-center gap-12 lg:grid-cols-2">
          <div>
            <p className="mb-3 font-mono text-[10px] uppercase tracking-[0.2em] text-primary">
              Clinical motion capture · v0.1
            </p>
            <h1 className="text-balance text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
              Phone-camera gait and hand movement capture, built for clinicians.
            </h1>
            <p className="mt-4 max-w-xl text-base text-muted-foreground">
              Record standardized motion sessions, organize them per patient, and review extracted
              metrics — stride length, cadence, joint angles, hand tremor, symmetry — without specialized hardware.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Button asChild size="lg">
                <Link to="/auth" search={{ mode: "signup" }}>
                  Create clinician account <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
              <Button variant="outline" size="lg" onClick={continueAsGuest} disabled={guestBusy}>
                <UserCircle className="mr-2 h-4 w-4" />
                {guestBusy ? "Starting…" : "Continue as guest"}
              </Button>
              <Button asChild variant="ghost" size="lg">
                <Link to="/auth" search={{ mode: "signin" }}>I already have one</Link>
              </Button>
            </div>
            <p className="mt-4 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
              <Lock className="mr-1 inline h-3 w-3" /> Guest data lives on this device · upgrade anytime
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-6">
            <ul className="space-y-5">
              <Feature icon={<Video className="h-5 w-5" />} title="Capture">
                Record gait or hand sessions from any device camera with framing guides and per-task protocols.
              </Feature>
              <Feature icon={<Activity className="h-5 w-5" />} title="Gait metrics">
                Stride length, cadence, step width, gait speed, sway, joint angles, symmetry index.
              </Feature>
              <Feature icon={<Hand className="h-5 w-5" />} title="Hand metrics">
                Finger-tap rate, range of motion, tremor amplitude, pinch force, symmetry.
              </Feature>
              <Feature icon={<LineChart className="h-5 w-5" />} title="Patient timeline">
                Group sessions per patient, compare over time, export raw video plus JSON/CSV.
              </Feature>
            </ul>
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto max-w-6xl px-4 py-6 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
          Motiontrace · for clinical research use
        </div>
      </footer>
    </div>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-3">
      <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary text-primary-foreground">
        <Activity className="h-5 w-5" strokeWidth={2.5} />
      </div>
      <div>
        <p className="font-mono text-sm font-semibold tracking-tight">MOTIONTRACE</p>
        <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
          Gait & hand analysis
        </p>
      </div>
    </div>
  );
}

function Feature({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-4">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
        {icon}
      </div>
      <div>
        <p className="font-semibold text-foreground">{title}</p>
        <p className="text-sm text-muted-foreground">{children}</p>
      </div>
    </li>
  );
}
