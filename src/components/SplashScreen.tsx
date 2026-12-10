import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

interface SplashScreenProps {
  onDone: () => void;
}

/**
 * Brand splash shown on app open, before the nickname screen.
 * Tapping anywhere skips it.
 */
export const SplashScreen = ({ onDone }: SplashScreenProps) => {
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const fade = setTimeout(() => setLeaving(true), 1500);
    const done = setTimeout(onDone, 1900);
    return () => {
      clearTimeout(fade);
      clearTimeout(done);
    };
  }, [onDone]);

  return (
    <button
      type="button"
      aria-label="Continue to Julia"
      onClick={onDone}
      className={cn(
        "fixed inset-0 z-[200] flex w-full flex-col items-center justify-center gap-5 border-0 bg-background px-6 text-center transition-opacity duration-400",
        leaving ? "pointer-events-none opacity-0" : "opacity-100"
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-70"
        style={{
          background:
            "radial-gradient(60% 45% at 50% 30%, hsl(var(--primary) / 0.14), transparent 70%), radial-gradient(45% 35% at 80% 85%, hsl(var(--accent) / 0.16), transparent 70%)",
        }}
      />

      <div className="animate-splash-in relative flex flex-col items-center gap-5">
        <div className="relative">
          <div className="absolute inset-0 rounded-[2rem] bg-primary/20 blur-2xl" />
          <img
            src="/julia-logo.jpg"
            alt="Julia logo"
            className="relative h-36 w-36 rounded-[2rem] object-cover shadow-xl ring-1 ring-border sm:h-44 sm:w-44"
          />
        </div>

        <div className="space-y-1.5">
          <h1 className="text-4xl font-bold tracking-tight text-primary sm:text-5xl">Julia</h1>
          <p className="text-sm font-medium text-foreground/80 sm:text-base">
            Supportive Conversations. Safe Spaces.
          </p>
        </div>

        <div className="flex items-center gap-1.5" aria-hidden>
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="h-2 w-2 animate-pulse rounded-full bg-primary/70"
              style={{ animationDelay: `${i * 160}ms` }}
            />
          ))}
        </div>

        <p className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
          Anonymous · Private · Ephemeral
        </p>
      </div>
    </button>
  );
};

export default SplashScreen;
