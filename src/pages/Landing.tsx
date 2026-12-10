import { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Shield,
  MessageCircle,
  Clock,
  Users,
  Loader2,
  KeyRound,
  ArrowLeft,
  MessageSquareDashed,
  Eye,
  EyeOff,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { InstallAppButton } from "@/components/InstallAppButton";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ReclaimKeyDialog } from "@/components/ReclaimKeyDialog";
import { usePageMeta } from "@/hooks/usePageMeta";
import {
  getReclaimToken,
  setReclaimToken,
  generateReclaimToken,
  isValidReclaimKey,
  normalizeReclaimKey,
} from "@/utils/reclaimToken";
import { bindReclaimKey, isRecoveryFunctionUnavailable } from "@/utils/reclaimAccount";

const safeNext = (raw: string | null): string | null => {
  if (!raw) return null;
  try {
    const decoded = decodeURIComponent(raw);
    if (decoded.startsWith("/") && !decoded.startsWith("//")) return decoded;
  } catch {
    // ignore malformed values
  }
  return null;
};

type Mode = "join" | "restore";

const Landing = () => {
  const [mode, setMode] = useState<Mode>("join");
  const [nickname, setNickname] = useState("");
  const [reclaimKeyInput, setReclaimKeyInput] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [showGuidelines, setShowGuidelines] = useState(false);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [redirectTarget, setRedirectTarget] = useState<string | null>(null);
  const [newKey, setNewKey] = useState<{ nickname: string; token: string } | null>(null);

  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextParam = safeNext(searchParams.get("next"));

  usePageMeta(
    "Julia — Anonymous, Supportive Chat",
    "Julia is a privacy-first anonymous chat app. Join with just a nickname, talk in supportive rooms or private whispers, and leave no trace."
  );

  const goNext = useCallback(
    (fallback: string) => navigate(nextParam ?? fallback, { replace: true }),
    [navigate, nextParam]
  );

  // Show logout/deleted toast if Quick Exit or account deletion just ran
  useEffect(() => {
    if (sessionStorage.getItem("julia-hali-account-deleted")) {
      sessionStorage.removeItem("julia-hali-account-deleted");
      toast.success("Your account has been deleted");
    } else if (sessionStorage.getItem("julia-hali-just-logged-out")) {
      sessionStorage.removeItem("julia-hali-just-logged-out");
      toast.success("You've been logged out");
    }
  }, []);

  // Auto-redirect to rooms if the user already has an active session + profile
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user || cancelled) {
          if (!cancelled) setIsCheckingSession(false);
          return;
        }
        const { data: profile } = await supabase
          .from("users")
          .select("id, nickname")
          .eq("auth_uid", user.id)
          .maybeSingle();
        if (profile && !cancelled) {
          setRedirectTarget("rooms");
          setTimeout(() => {
            if (!cancelled) goNext("/rooms");
          }, 600);
        } else if (!cancelled) {
          setIsCheckingSession(false);
        }
      } catch (err) {
        console.error("Session check failed:", err);
        if (!cancelled) setIsCheckingSession(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [goNext]);

  /** Make sure the device holds a recovery key for a profile we already own. */
  const ensureLocalKey = async (nick: string, userId: string) => {
    const existing = getReclaimToken(nick);
    if (existing) return existing;
    const token = generateReclaimToken();
    const bound = await bindReclaimKey(userId, token);
    if (!bound.ok) {
      console.error("Could not bind recovery key:", bound.error);
      return null;
    }
    setReclaimToken(nick, token);
    return token;
  };

  const handleJoin = async () => {
    const trimmed = nickname.trim();

    if (!trimmed) {
      toast.error("Please enter a nickname");
      return;
    }
    if (trimmed.length < 3 || trimmed.length > 20) {
      toast.error("Nickname must be 3-20 characters");
      return;
    }

    setIsLoading(true);

    try {
      // 1. Is the nickname locked by an existing account?
      const { data: existingNickname } = await supabase
        .from("active_nicknames")
        .select("nickname, user_id")
        .eq("nickname", trimmed)
        .maybeSingle();

      if (existingNickname) {
        const localToken = getReclaimToken(trimmed);

        if (!localToken) {
          setMode("restore");
          setReclaimKeyInput("");
          toast.info("That nickname is taken. Enter its recovery key to restore it.");
          return;
        }

        // Drop any other session before rebinding the profile to this device
        const {
          data: { user: currentUser },
        } = await supabase.auth.getUser();
        let hasSession = !!currentUser;

        if (currentUser) {
          const { data: profile } = await supabase
            .from("users")
            .select("nickname")
            .eq("auth_uid", currentUser.id)
            .maybeSingle();
          if (!profile || profile.nickname.toLowerCase() !== trimmed.toLowerCase()) {
            await supabase.auth.signOut();
            hasSession = false;
          }
        }

        if (!hasSession) {
          const { error: authError } = await supabase.auth.signInAnonymously();
          if (authError) throw authError;
        }

        const { data: reclaimedId, error: reclaimError } = await supabase.rpc(
          "reclaim_nickname",
          { p_nickname: trimmed, p_token: localToken }
        );

        if (reclaimError || !reclaimedId) {
          await supabase.auth.signOut();
          setMode("restore");
          setReclaimKeyInput("");
          toast.error("That saved key no longer works. Enter your recovery key to restore it.");
          return;
        }

        toast.success("Welcome back!");
        goNext("/rooms");
        return;
      }

      // 2. Nickname is free. Reuse the current session only if it has no profile yet.
      const {
        data: { user: existingUser },
      } = await supabase.auth.getUser();

      let authUid = existingUser?.id;

      if (existingUser) {
        const { data: existingProfile } = await supabase
          .from("users")
          .select("id, nickname")
          .eq("auth_uid", existingUser.id)
          .maybeSingle();

        if (existingProfile) {
          if (existingProfile.nickname.toLowerCase() === trimmed.toLowerCase()) {
            await ensureLocalKey(existingProfile.nickname, existingProfile.id);
            toast.success("Welcome back!");
            goNext("/rooms");
            return;
          }
          // A different account is active on this device — start a fresh one.
          await supabase.auth.signOut();
          authUid = undefined;
        }
      }

      if (!authUid) {
        const { data: authData, error: authError } = await supabase.auth.signInAnonymously();
        if (authError) throw authError;
        authUid = authData.user?.id;
      }
      if (!authUid) throw new Error("Failed to create anonymous session");

      // 3. Create the profile and lock the nickname.
      const { data: userData, error: userError } = await supabase
        .from("users")
        .insert({ auth_uid: authUid, nickname: trimmed })
        .select()
        .single();
      if (userError) throw userError;

      const { error: lockError } = await supabase
        .from("active_nicknames")
        .insert({ nickname: trimmed, user_id: userData.id });
      if (lockError) throw lockError;

      // 4. Issue the 64-character recovery key bound to this nickname.
      const token = generateReclaimToken();
      const bound = await bindReclaimKey(userData.id, token);
      if (!bound.ok) {
        console.error("Could not bind recovery key:", bound.error);
        toast.warning("Joined, but your recovery key couldn't be saved on the server yet.");
      }

      setReclaimToken(trimmed, token);
      setNewKey({ nickname: trimmed, token });
      toast.success("Welcome to Julia!");
    } catch (error) {
      console.error("Error joining:", error);
      toast.error("Failed to join. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleRestore = async () => {
    const trimmed = nickname.trim();
    const key = normalizeReclaimKey(reclaimKeyInput);

    if (trimmed.length < 3 || trimmed.length > 20) {
      toast.error("Nickname must be 3-20 characters");
      return;
    }
    if (!isValidReclaimKey(key)) {
      toast.error("Recovery keys are 64 characters: letters a-f and numbers 0-9.");
      return;
    }

    setIsLoading(true);

    try {
      // Always start a clean anonymous session before rebinding the profile.
      await supabase.auth.signOut();
      const { error: authError } = await supabase.auth.signInAnonymously();
      if (authError) throw authError;

      const { data: reclaimedId, error: reclaimError } = await supabase.rpc(
        "reclaim_nickname",
        { p_nickname: trimmed, p_token: key }
      );

      if (reclaimError) {
        await supabase.auth.signOut();
        toast.error(
          isRecoveryFunctionUnavailable(reclaimError)
            ? "Recovery is temporarily unavailable on this server. Please try again later."
            : "Could not restore this nickname. Please try again."
        );
        return;
      }
      if (!reclaimedId) {
        await supabase.auth.signOut();
        toast.error("That key doesn't match this nickname. Check it and try again.");
        return;
      }

      setReclaimToken(trimmed, key);
      toast.success("Welcome back — your nickname is restored");
      goNext("/rooms");
    } catch (error) {
      console.error("Error restoring account:", error);
      toast.error("Could not restore this nickname. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  if (isCheckingSession) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="relative">
            <div className="absolute inset-0 animate-pulse rounded-full bg-primary/20 blur-xl" />
            <Loader2 className="relative h-12 w-12 animate-spin text-primary" />
          </div>
          <div className="space-y-1">
            <p className="text-base font-medium text-foreground">
              {redirectTarget ? `Taking you to ${redirectTarget}…` : "Checking your session…"}
            </p>
            <p className="text-xs text-muted-foreground">Just a moment</p>
          </div>
        </div>
      </div>
    );
  }

  const switchMode = (next: Mode) => {
    setMode(next);
    setShowGuidelines(false);
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(50% 40% at 15% 0%, hsl(var(--primary) / 0.14), transparent 70%), radial-gradient(45% 40% at 95% 90%, hsl(var(--accent) / 0.16), transparent 70%)",
        }}
      />

      <InstallAppButton />

      <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-4">
        <div className="flex items-center gap-2">
          <img
            src="/julia-logo.jpg"
            alt="Julia logo"
            className="h-10 w-10 rounded-xl object-cover shadow-sm ring-1 ring-border"
          />
          <div className="leading-tight">
            <p className="text-lg font-bold text-primary">Julia</p>
            <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
              Safe spaces
            </p>
          </div>
        </div>
        <ThemeToggle />
      </header>

      <main className="relative z-10 mx-auto grid w-full max-w-5xl items-center gap-10 px-4 pb-12 pt-2 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14 lg:pt-10">
        {/* Brand story (desktop) */}
        <section className="hidden flex-col gap-6 lg:flex">
          <img
            src="/julia-logo.jpg"
            alt="Julia — supportive conversations, safe spaces"
            className="h-56 w-56 rounded-[2rem] object-cover shadow-xl ring-1 ring-border"
          />
          <div className="space-y-3">
            <h2 className="text-4xl font-bold leading-tight tracking-tight text-foreground">
              A safe place to be <span className="text-primary">heard.</span>
            </h2>
            <p className="max-w-md text-base text-muted-foreground">
              No email. No phone number. No password. Pick a nickname and join a supportive
              conversation — everything disappears after three days.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { icon: Shield, label: "Anonymous" },
              { icon: Clock, label: "3-day messages" },
              { icon: Users, label: "Supportive rooms" },
              { icon: MessageSquareDashed, label: "Private whispers" },
            ].map(({ icon: Icon, label }) => (
              <span
                key={label}
                className="inline-flex items-center gap-1.5 rounded-full border bg-card/70 px-3 py-1.5 text-xs font-medium text-foreground/80"
              >
                <Icon className="h-3.5 w-3.5 text-primary" />
                {label}
              </span>
            ))}
          </div>
        </section>

        {/* Entry card */}
        <Card className="mx-auto w-full max-w-md border-border/70 shadow-xl backdrop-blur-sm">
          <CardHeader className="space-y-2 text-center">
            <img
              src="/julia-logo.jpg"
              alt="Julia logo"
              className="mx-auto mb-2 h-24 w-24 rounded-2xl object-cover shadow-md ring-1 ring-border lg:hidden"
            />
            <CardTitle className="text-2xl font-bold sm:text-3xl">
              {mode === "join" ? "Julia" : "Welcome back"}
            </CardTitle>
            <CardDescription className="text-sm sm:text-base">
              {mode === "join"
                ? "Supportive Conversations. Safe Spaces."
                : "Restore your nickname with your recovery key"}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4 sm:space-y-5">
            {showGuidelines ? (
              <div className="max-h-[22rem] space-y-4 overflow-y-auto pr-1">
                <h3 className="text-lg font-semibold">Community Guidelines</h3>
                <div className="space-y-3 text-sm">
                  <div>
                    <h4 className="mb-1 font-medium">🤝 Be Respectful</h4>
                    <p className="text-muted-foreground">
                      Treat everyone with kindness and empathy. No harassment, hate speech, or
                      discrimination.
                    </p>
                  </div>
                  <div>
                    <h4 className="mb-1 font-medium">🔒 Stay Anonymous</h4>
                    <p className="text-muted-foreground">
                      Don't share personal information like real names, locations, or contact
                      details.
                    </p>
                  </div>
                  <div>
                    <h4 className="mb-1 font-medium">💬 Keep it Supportive</h4>
                    <p className="text-muted-foreground">
                      This is a safe space for open conversations. Listen, support, and be
                      understanding.
                    </p>
                  </div>
                  <div>
                    <h4 className="mb-1 font-medium">⚠️ No Spam or Abuse</h4>
                    <p className="text-muted-foreground">
                      Don't flood chats with repeated messages or offensive content.
                    </p>
                  </div>
                  <div>
                    <h4 className="mb-1 font-medium">🛡️ Report Issues</h4>
                    <p className="text-muted-foreground">
                      If you see inappropriate content, use the report function.
                    </p>
                  </div>
                  <div>
                    <h4 className="mb-1 font-medium">⏰ Temporary Chats</h4>
                    <p className="text-muted-foreground">
                      All messages automatically delete after 3 days for your privacy.
                    </p>
                  </div>
                </div>
              </div>
            ) : mode === "join" ? (
              <>
                <div className="grid grid-cols-2 gap-2 sm:gap-3">
                  <div className="flex flex-col items-center rounded-lg bg-muted/50 p-3 text-center">
                    <Shield className="mb-1 h-5 w-5 text-primary" />
                    <p className="text-xs font-medium">Anonymous</p>
                  </div>
                  <div className="flex flex-col items-center rounded-lg bg-muted/50 p-3 text-center">
                    <Clock className="mb-1 h-5 w-5 text-primary" />
                    <p className="text-xs font-medium">3-Day Chats</p>
                  </div>
                  <div className="flex flex-col items-center rounded-lg bg-muted/50 p-3 text-center">
                    <Users className="mb-1 h-5 w-5 text-primary" />
                    <p className="text-xs font-medium">Community</p>
                  </div>
                  <div className="flex flex-col items-center rounded-lg bg-muted/50 p-3 text-center">
                    <MessageCircle className="mb-1 h-5 w-5 text-primary" />
                    <p className="text-xs font-medium">Real-time</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="nickname">Choose a Nickname</Label>
                  <Input
                    id="nickname"
                    placeholder="Enter your nickname"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleJoin()}
                    maxLength={20}
                    autoComplete="off"
                    autoCapitalize="none"
                    disabled={isLoading}
                    className="text-base"
                  />
                  <p className="text-xs text-muted-foreground">
                    3-20 characters. Your nickname is permanent — keep your recovery key safe.
                  </p>
                </div>

                <Alert>
                  <AlertDescription className="text-xs sm:text-sm">
                    By joining, you agree to our{" "}
                    <button
                      onClick={() => setShowGuidelines(true)}
                      className="text-primary underline hover:text-primary/80"
                    >
                      Community Guidelines
                    </button>
                  </AlertDescription>
                </Alert>

                <button
                  type="button"
                  onClick={() => switchMode("restore")}
                  className="flex w-full items-center justify-center gap-1.5 text-xs font-medium text-primary hover:underline"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  I have a recovery key
                </button>
              </>
            ) : (
              <>
                <div className="space-y-2">
                  <Label htmlFor="restore-nickname">Nickname</Label>
                  <Input
                    id="restore-nickname"
                    placeholder="Your nickname"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    maxLength={20}
                    autoComplete="off"
                    autoCapitalize="none"
                    disabled={isLoading}
                    className="text-base"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="reclaim-key">Recovery key</Label>
                  <div className="relative">
                    <Input
                      id="reclaim-key"
                      placeholder="Paste your 64-character key"
                      value={reclaimKeyInput}
                      onChange={(e) => setReclaimKeyInput(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleRestore()}
                      type={showKey ? "text" : "password"}
                      autoComplete="off"
                      spellCheck={false}
                      disabled={isLoading}
                      className="pr-10 font-mono text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((v) => !v)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                      aria-label={showKey ? "Hide key" : "Show key"}
                    >
                      {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Spaces and dashes are ignored. The key is 64 characters.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => navigate("/recovery")}
                  className="flex w-full items-center justify-center gap-1.5 text-xs font-medium text-primary hover:underline"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Only have the key? Restore without a nickname
                </button>

                <button
                  type="button"
                  onClick={() => switchMode("join")}
                  className="flex w-full items-center justify-center gap-1.5 text-xs font-medium text-primary hover:underline"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to new nickname
                </button>
              </>
            )}
          </CardContent>

          <CardFooter className="flex gap-2">
            {showGuidelines ? (
              <>
                <Button variant="outline" onClick={() => setShowGuidelines(false)} className="flex-1">
                  Back
                </Button>
                <Button
                  onClick={handleJoin}
                  disabled={isLoading || !nickname.trim()}
                  className="flex-1"
                >
                  {isLoading ? "Joining..." : "Accept & Join"}
                </Button>
              </>
            ) : mode === "join" ? (
              <Button
                onClick={handleJoin}
                disabled={isLoading || !nickname.trim()}
                className="w-full"
                size="lg"
              >
                {isLoading ? "Joining..." : "Start Chatting"}
              </Button>
            ) : (
              <Button
                onClick={handleRestore}
                disabled={isLoading || !nickname.trim() || !reclaimKeyInput.trim()}
                className="w-full"
                size="lg"
              >
                {isLoading ? "Restoring..." : "Restore my nickname"}
              </Button>
            )}
          </CardFooter>
        </Card>
      </main>

      <footer className="relative z-10 pb-6 text-center text-[11px] text-muted-foreground">
        Julia · Anonymous · Chats disappear after 3 days
      </footer>

      <ReclaimKeyDialog
        open={!!newKey}
        onOpenChange={(open) => {
          if (!open) setNewKey(null);
        }}
        nickname={newKey?.nickname ?? ""}
        token={newKey?.token ?? ""}
        dismissible={false}
        onContinue={() => {
          const nick = newKey?.nickname;
          setNewKey(null);
          if (nick) goNext("/rooms");
        }}
        continueLabel="Save & continue to rooms"
      />
    </div>
  );
};

export default Landing;
