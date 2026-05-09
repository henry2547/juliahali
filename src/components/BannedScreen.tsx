import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import bannedArt from "@/assets/banned-screen.jpg";

interface Props {
  reason?: string | null;
  until?: string | null; // ISO string
}

const REASON_LABELS: Record<string, string> = {
  harassment: "Harassment or bullying",
  spam: "Spam or self-promotion",
  hate: "Hate speech",
  nsfw: "Sexual or explicit content",
  impersonation: "Impersonation",
  other: "Community guideline violation",
};

const formatWindow = (until: string | null | undefined): { label: string; permanent: boolean } => {
  if (!until) return { label: "Permanent — please reflect before returning.", permanent: true };
  const target = new Date(until).getTime();
  const ms = target - Date.now();
  if (ms <= 0) return { label: "Window already ended — try signing back in.", permanent: false };
  const hours = Math.floor(ms / 3_600_000);
  const days = Math.floor(hours / 24);
  if (days >= 1) return { label: `Lifted in ~${days} day${days === 1 ? "" : "s"}`, permanent: false };
  if (hours >= 1) return { label: `Lifted in ~${hours} hour${hours === 1 ? "" : "s"}`, permanent: false };
  const mins = Math.max(1, Math.floor(ms / 60_000));
  return { label: `Lifted in ~${mins} min${mins === 1 ? "" : "s"}`, permanent: false };
};

const BannedScreen = ({ reason, until }: Props) => {
  const navigate = useNavigate();
  const [, force] = useState(0);

  // Tick every minute so the countdown stays fresh
  useEffect(() => {
    if (!until) return;
    const t = setInterval(() => force((n) => n + 1), 60_000);
    return () => clearInterval(t);
  }, [until]);

  const handleSignOut = async () => {
    try {
      Object.keys(localStorage)
        .filter((k) => k.startsWith("julia-hali"))
        .forEach((k) => localStorage.removeItem(k));
      await supabase.auth.signOut();
    } finally {
      navigate("/", { replace: true });
    }
  };

  const reasonLabel = reason ? REASON_LABELS[reason] ?? reason : null;
  const window = formatWindow(until);
  const untilFormatted = until
    ? new Date(until).toLocaleString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : null;

  return (
    <div
      role="alertdialog"
      aria-labelledby="banned-title"
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-background px-6 py-10 text-center overflow-y-auto"
    >
      <div className="max-w-sm w-full mx-auto flex flex-col items-center gap-6">
        <img
          src={bannedArt}
          alt=""
          width={1024}
          height={1024}
          className="w-44 h-44 sm:w-52 sm:h-52 rounded-3xl object-cover shadow-xl ring-1 ring-border"
        />

        <div className="space-y-2">
          <h1 id="banned-title" className="text-2xl font-semibold tracking-tight">
            Your access has been paused
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            A moderator has restricted this account so the room stays kind for everyone.
          </p>
        </div>

        <div className="w-full rounded-2xl border bg-card p-4 text-left space-y-3">
          <div>
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Reason</p>
            <p className="text-sm font-medium mt-0.5">
              {reasonLabel ?? <span className="text-muted-foreground italic">Not specified</span>}
            </p>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Time window</p>
            <p className={`text-sm font-medium mt-0.5 ${window.permanent ? "text-destructive" : ""}`}>
              {window.label}
            </p>
            {untilFormatted && (
              <p className="text-[11px] text-muted-foreground mt-0.5">until {untilFormatted}</p>
            )}
          </div>
        </div>

        <div className="w-full flex flex-col gap-2 pt-1">
          <Button onClick={handleSignOut} className="w-full" size="lg">
            Sign out
          </Button>
          <p className="text-[11px] text-muted-foreground">
            All local data on this device will be cleared.
          </p>
        </div>
      </div>
    </div>
  );
};

export default BannedScreen;
