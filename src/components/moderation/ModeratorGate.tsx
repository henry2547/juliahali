import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Loader2, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

/**
 * Shared gate for every moderator screen (/dashboard, /logs, /moderation-panel).
 *
 * Moderators sign in with the dedicated email/password identity used by
 * /moderation; anonymous chat sessions never satisfy the role check.
 */
export const ModeratorGate = ({ children }: { children: ReactNode }) => {
  const [authChecked, setAuthChecked] = useState(false);
  const [isMod, setIsMod] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signingIn, setSigningIn] = useState(false);

  const checkRole = useCallback(async (): Promise<boolean> => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      setHasSession(!!user);
      if (!user) {
        setIsMod(false);
        setAccessError(null);
        return false;
      }
      const { data, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id)
        .in("role", ["moderator", "admin"])
        .maybeSingle();
      if (error) {
        setIsMod(false);
        setAccessError(`Couldn't verify moderator access: ${error.message}`);
        return false;
      }
      setIsMod(!!data);
      setAccessError(null);
      return !!data;
    } catch {
      setIsMod(false);
      setAccessError("Couldn't verify moderator access. Check your connection and try again.");
      return false;
    } finally {
      // Never leave the screen stuck on "Checking moderator access…" when the check fails.
      setAuthChecked(true);
    }
  }, []);

  useEffect(() => {
    void checkRole();
  }, [checkRole]);

  // Security: drop a moderator session that has been idle for 20 minutes.
  useEffect(() => {
    if (!isMod) return;
    let lastActive = Date.now();
    const bump = () => {
      lastActive = Date.now();
    };
    const events: (keyof WindowEventMap)[] = ["pointerdown", "keydown", "touchstart"];
    events.forEach((event) => window.addEventListener(event, bump, { passive: true }));

    const timer = window.setInterval(() => {
      if (Date.now() - lastActive < 20 * 60 * 1000) return;
      window.clearInterval(timer);
      toast.error("Signed out after 20 minutes of inactivity");
      void supabase.auth.signOut().then(() => setIsMod(false));
    }, 30_000);

    return () => {
      events.forEach((event) => window.removeEventListener(event, bump));
      window.clearInterval(timer);
    };
  }, [isMod]);

  const handleSignIn = async (e: FormEvent) => {
    e.preventDefault();
    setSigningIn(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      toast.error(error.message);
      setSigningIn(false);
      return;
    }
    const granted = await checkRole();
    setSigningIn(false);
    if (!granted) {
      setAccessError("This account signed in but has no moderator role.");
    }
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Checking moderator access…
      </div>
    );
  }

  if (!isMod) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-primary/10 via-background to-accent/10">
        <Card className="w-full max-w-sm border-border/60 shadow-xl backdrop-blur">
          <CardHeader className="text-center">
            <div className="mx-auto mb-2 rounded-2xl bg-primary/10 p-3 w-fit">
              <ShieldCheck className="h-7 w-7 text-primary" />
            </div>
            <CardTitle>Admin · Moderator</CardTitle>
            <CardDescription>
              {hasSession
                ? "You're signed in as a chat guest. Sign in with your moderator email to continue."
                : "Restricted area for trusted staff only."}
            </CardDescription>
            {accessError && <p className="mt-2 text-xs text-destructive">{accessError}</p>}
          </CardHeader>
          <CardContent>
            <form className="space-y-3" onSubmit={handleSignIn}>
              <div className="space-y-1.5">
                <Label htmlFor="mod-email">Email</Label>
                <Input
                  id="mod-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mod-password">Password</Label>
                <Input
                  id="mod-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              <Button type="submit" className="w-full" disabled={signingIn}>
                {signingIn ? "Signing in…" : "Sign in"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
};
