import { Link, useNavigate } from "@tanstack/react-router";
import { Activity, Hand, LogOut, UserPlus, Users, Video } from "lucide-react";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export function AppShell({ children, active }: { children: React.ReactNode; active?: "dashboard" | "patients" }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [isGuest, setIsGuest] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setIsGuest(!!data.user?.is_anonymous);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setIsGuest(!!session?.user?.is_anonymous);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", search: { mode: "signin" }, replace: true });
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      {isGuest && (
        <div className="border-b border-accent/30 bg-accent/10">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2 font-mono text-[10px] uppercase tracking-widest text-accent-foreground">
            <span>Guest session · data persists on this device only</span>
            <Link
              to="/auth"
              search={{ mode: "signup" }}
              className="inline-flex items-center gap-1.5 rounded px-2 py-1 hover:bg-accent/20"
            >
              <UserPlus className="h-3 w-3" /> Save by creating account
            </Link>
          </div>
        </div>
      )}
      <header className="sticky top-0 z-30 border-b border-border bg-background/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <Link to="/dashboard" className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Activity className="h-5 w-5" strokeWidth={2.5} />
            </div>
            <div className="hidden sm:block">
              <p className="font-mono text-sm font-semibold tracking-tight">MOTIONTRACE</p>
              <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                Gait & hand analysis
              </p>
            </div>
          </Link>
          <nav className="flex items-center gap-1">
            <NavLink to="/dashboard" active={active === "dashboard"} icon={<Video className="h-4 w-4" />}>
              Capture
            </NavLink>
            <NavLink to="/patients" active={active === "patients"} icon={<Users className="h-4 w-4" />}>
              Patients
            </NavLink>
            <button
              onClick={signOut}
              className="ml-1 inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-mono text-[11px] uppercase tracking-widest text-muted-foreground transition hover:bg-muted hover:text-foreground"
            >
              <LogOut className="h-4 w-4" /> <span className="hidden sm:inline">{isGuest ? "Exit guest" : "Sign out"}</span>
            </button>
          </nav>
        </div>
      </header>
      <main>{children}</main>
    </div>
  );
}

function NavLink({ to, active, icon, children }: { to: "/dashboard" | "/patients"; active?: boolean; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <Link
      to={to}
      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-mono text-[11px] uppercase tracking-widest transition ${
        active
          ? "bg-primary/10 text-primary"
          : "text-muted-foreground hover:bg-muted hover:text-foreground"
      }`}
    >
      {icon}
      <span className="hidden sm:inline">{children}</span>
    </Link>
  );
}

export function TypeBadge({ type }: { type: "gait" | "hand" }) {
  return (
    <span
      className={`inline-flex h-5 items-center gap-1 rounded px-1.5 font-mono text-[10px] uppercase tracking-widest ${
        type === "gait" ? "bg-primary/15 text-primary" : "bg-accent/15 text-accent"
      }`}
    >
      {type === "gait" ? <Video className="h-3 w-3" /> : <Hand className="h-3 w-3" />}
      {type}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const style: Record<string, string> = {
    captured: "bg-muted text-muted-foreground",
    processing: "bg-accent/15 text-accent",
    analyzed: "bg-primary/15 text-primary",
    failed: "bg-destructive/15 text-destructive",
  };
  return (
    <span className={`inline-flex h-5 items-center rounded px-1.5 font-mono text-[10px] uppercase tracking-widest ${style[status] ?? style.captured}`}>
      {status}
    </span>
  );
}
