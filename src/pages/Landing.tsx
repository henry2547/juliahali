import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

const safeNext = (raw: string | null): string | null => {
  if (!raw) return null;
  try {
    const decoded = decodeURIComponent(raw);
    if (decoded.startsWith("/") && !decoded.startsWith("//")) return decoded;
  } catch {}
  return null;
};
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Shield, MessageCircle, Clock, Users, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { InstallAppButton } from "@/components/InstallAppButton";
import { getReclaimToken, setReclaimToken, generateReclaimToken } from "@/utils/reclaimToken";

const Landing = () => {
  const [nickname, setNickname] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showGuidelines, setShowGuidelines] = useState(false);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [redirectTarget, setRedirectTarget] = useState<string | null>(null);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextParam = safeNext(searchParams.get("next"));
  const goNext = (fallback: string) => navigate(nextParam ?? fallback, { replace: true });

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

  // Auto-redirect to rooms if user already has an active session + profile
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user || cancelled) {
          if (!cancelled) setIsCheckingSession(false);
          return;
        }
        const { data: profile } = await supabase
          .from("users")
          .select("id")
          .eq("auth_uid", user.id)
          .maybeSingle();
        if (profile && !cancelled) {
          // Always send returning users to the room picker so they can choose freshly.
          setRedirectTarget("rooms");
          setTimeout(() => {
            if (!cancelled) navigate("/rooms", { replace: true });
          }, 600);
        } else if (!cancelled) {
          setIsCheckingSession(false);
        }
      } catch (err) {
        console.error("Session check failed:", err);
        if (!cancelled) setIsCheckingSession(false);
      }
    })();
    return () => { cancelled = true; };
  }, [navigate]);

  if (isCheckingSession) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-primary/5 via-background to-accent/5">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="relative">
            <div className="absolute inset-0 rounded-full bg-primary/20 blur-xl animate-pulse" />
            <Loader2 className="relative h-12 w-12 text-primary animate-spin" />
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

  const handleJoin = async () => {
    if (!nickname.trim()) {
      toast.error("Please enter a nickname");
      return;
    }

    if (nickname.length < 3 || nickname.length > 20) {
      toast.error("Nickname must be 3-20 characters");
      return;
    }

    setIsLoading(true);

    try {
      // Check if there's already an active session
      const { data: { user: existingUser } } = await supabase.auth.getUser();

      if (existingUser) {
        // Returning user — check if they have a profile with this nickname
        const { data: existingProfile } = await supabase
          .from("users")
          .select("*")
          .eq("auth_uid", existingUser.id)
          .single();

        if (existingProfile) {
          // Already has a profile — ensure a local reclaim token exists for this device
          if (!getReclaimToken(existingProfile.nickname)) {
            const token = generateReclaimToken();
            const { error: tokenError } = await supabase.rpc("set_reclaim_token", { p_token: token });
            if (!tokenError) setReclaimToken(existingProfile.nickname, token);
          }
          toast.success("Welcome back!");
          navigate("/rooms");
          return;
        }

        // Has auth but no profile — check nickname availability and create profile
        const { data: nicknameTaken } = await supabase
          .from("active_nicknames")
          .select("*")
          .eq("nickname", nickname.trim())
          .single();

        if (nicknameTaken) {
          // Check if the nickname belongs to this user
          const { data: ownUser } = await supabase
            .from("users")
            .select("id")
            .eq("auth_uid", existingUser.id)
            .single();

          if (!ownUser || nicknameTaken.user_id !== ownUser?.id) {
            toast.error("This nickname is already taken. Please choose another.");
            setIsLoading(false);
            return;
          }
        }

        // Create user profile for existing auth
        const { data: userData, error: userError } = await supabase
          .from("users")
          .insert({
            auth_uid: existingUser.id,
            nickname: nickname.trim(),
          })
          .select()
          .single();

        if (userError) throw userError;

        await supabase.from("active_nicknames").insert({
          nickname: nickname.trim(),
          user_id: userData.id,
        });

        toast.success("Welcome to Julia!");
        navigate("/rooms");
        return;
      }

      // New user — check nickname availability
      const trimmed = nickname.trim();
      const { data: existingNickname } = await supabase
        .from("active_nicknames")
        .select("*")
        .eq("nickname", trimmed)
        .maybeSingle();

      // If nickname is taken, try to reclaim it with a local device token
      if (existingNickname) {
        const localToken = getReclaimToken(trimmed);
        if (!localToken) {
          toast.error("This nickname is already taken. Please choose another.");
          setIsLoading(false);
          return;
        }

        // Sign in anonymously so we have an auth session to bind to
        const { data: authData, error: authError } = await supabase.auth.signInAnonymously();
        if (authError) throw authError;
        if (!authData.user?.id) throw new Error("Failed to create anonymous session");

        const { data: reclaimedId, error: reclaimError } = await supabase.rpc(
          "reclaim_nickname",
          { p_nickname: trimmed, p_token: localToken }
        );

        if (reclaimError || !reclaimedId) {
          // Token didn't match — sign back out so we don't leave an orphan session
          await supabase.auth.signOut();
          toast.error("This nickname is already taken. Please choose another.");
          setIsLoading(false);
          return;
        }

        toast.success("Welcome back!");
        navigate("/rooms");
        return;
      }

      // Sign in anonymously
      const { data: authData, error: authError } = await supabase.auth.signInAnonymously();
      if (authError) throw authError;

      const authUid = authData.user?.id;
      if (!authUid) throw new Error("Failed to create anonymous session");

      // Create user profile
      const { data: userData, error: userError } = await supabase
        .from("users")
        .insert({
          auth_uid: authUid,
          nickname: trimmed,
        })
        .select()
        .single();

      if (userError) throw userError;

      // Lock the nickname
      await supabase.from("active_nicknames").insert({
        nickname: trimmed,
        user_id: userData.id,
      });

      // Issue a local reclaim token so this device can log back in as this nickname
      const token = generateReclaimToken();
      const { error: tokenError } = await supabase.rpc("set_reclaim_token", { p_token: token });
      if (!tokenError) {
        setReclaimToken(trimmed, token);
      }

      toast.success("Welcome to Julia!");
      navigate("/rooms");
    } catch (error) {
      console.error("Error joining:", error);
      toast.error("Failed to join. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-primary/5 via-background to-accent/5">
      <InstallAppButton />
      <Card className="w-full max-w-md shadow-xl">
        <CardHeader className="text-center space-y-2">
          <div className="flex justify-center mb-4">
            <MessageCircle className="h-12 w-12 sm:h-16 sm:w-16 text-primary" />
          </div>
          <CardTitle className="text-2xl sm:text-3xl font-bold">Julia</CardTitle>
          <CardDescription className="text-sm sm:text-base">
            Anonymous, safe, and supportive conversations
          </CardDescription>
        </CardHeader>
        
        <CardContent className="space-y-4 sm:space-y-6">
          {!showGuidelines ? (
            <>
              <div className="grid grid-cols-2 gap-3 sm:gap-4">
                <div className="flex flex-col items-center text-center p-3 sm:p-4 rounded-lg bg-muted/50">
                  <Shield className="h-5 w-5 sm:h-6 sm:w-6 text-primary mb-1 sm:mb-2" />
                  <p className="text-xs sm:text-sm font-medium">Anonymous</p>
                </div>
                <div className="flex flex-col items-center text-center p-3 sm:p-4 rounded-lg bg-muted/50">
                  <Clock className="h-5 w-5 sm:h-6 sm:w-6 text-primary mb-1 sm:mb-2" />
                  <p className="text-xs sm:text-sm font-medium">3-Day Chats</p>
                </div>
                <div className="flex flex-col items-center text-center p-3 sm:p-4 rounded-lg bg-muted/50">
                  <Users className="h-5 w-5 sm:h-6 sm:w-6 text-primary mb-1 sm:mb-2" />
                  <p className="text-xs sm:text-sm font-medium">Community</p>
                </div>
                <div className="flex flex-col items-center text-center p-3 sm:p-4 rounded-lg bg-muted/50">
                  <MessageCircle className="h-5 w-5 sm:h-6 sm:w-6 text-primary mb-1 sm:mb-2" />
                  <p className="text-xs sm:text-sm font-medium">Real-time</p>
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
                  disabled={isLoading}
                />
                <p className="text-xs text-muted-foreground">
                  3-20 characters. This nickname is yours for 3 days.
                </p>
              </div>

              <Alert>
                <AlertDescription className="text-xs sm:text-sm">
                  By joining, you agree to our{" "}
                  <button
                    onClick={() => setShowGuidelines(true)}
                    className="underline text-primary hover:text-primary/80"
                  >
                    Community Guidelines
                  </button>
                </AlertDescription>
              </Alert>
            </>
          ) : (
            <div className="space-y-4 max-h-80 sm:max-h-96 overflow-y-auto">
              <h3 className="font-semibold text-lg">Community Guidelines</h3>
              <div className="space-y-3 text-sm">
                <div>
                  <h4 className="font-medium mb-1">🤝 Be Respectful</h4>
                  <p className="text-muted-foreground">Treat everyone with kindness and empathy. No harassment, hate speech, or discrimination.</p>
                </div>
                <div>
                  <h4 className="font-medium mb-1">🔒 Stay Anonymous</h4>
                  <p className="text-muted-foreground">Don't share personal information like real names, locations, or contact details.</p>
                </div>
                <div>
                  <h4 className="font-medium mb-1">💬 Keep it Supportive</h4>
                  <p className="text-muted-foreground">This is a safe space for open conversations. Listen, support, and be understanding.</p>
                </div>
                <div>
                  <h4 className="font-medium mb-1">⚠️ No Spam or Abuse</h4>
                  <p className="text-muted-foreground">Don't flood chats with repeated messages or offensive content.</p>
                </div>
                <div>
                  <h4 className="font-medium mb-1">🛡️ Report Issues</h4>
                  <p className="text-muted-foreground">If you see inappropriate content, use the report function.</p>
                </div>
                <div>
                  <h4 className="font-medium mb-1">⏰ Temporary Chats</h4>
                  <p className="text-muted-foreground">All messages automatically delete after 3 days for your privacy.</p>
                </div>
              </div>
            </div>
          )}
        </CardContent>

        <CardFooter className="flex gap-2">
          {showGuidelines ? (
            <>
              <Button variant="outline" onClick={() => setShowGuidelines(false)} className="flex-1">
                Back
              </Button>
              <Button onClick={handleJoin} disabled={isLoading || !nickname.trim()} className="flex-1">
                {isLoading ? "Joining..." : "Accept & Join"}
              </Button>
            </>
          ) : (
            <Button onClick={handleJoin} disabled={isLoading || !nickname.trim()} className="w-full" size="lg">
              {isLoading ? "Joining..." : "Start Chatting"}
            </Button>
          )}
        </CardFooter>
      </Card>
    </div>
  );
};

export default Landing;
