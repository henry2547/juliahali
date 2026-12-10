import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Eye, EyeOff, KeyRound, Loader2, ShieldCheck } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePageMeta } from "@/hooks/usePageMeta";
import { isValidReclaimKey, normalizeReclaimKey } from "@/utils/reclaimToken";
import { reclaimAccountByKey } from "@/utils/reclaimAccount";
import { toast } from "sonner";

const Recovery = () => {
  const navigate = useNavigate();
  const [key, setKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [restored, setRestored] = useState<string | null>(null);

  usePageMeta(
    "Account recovery · Julia",
    "Restore your anonymous Julia nickname on a new device with your recovery key."
  );

  const handleRestore = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isValidReclaimKey(key)) {
      setError("Recovery keys are 64 characters: letters a-f and numbers 0-9.");
      return;
    }

    setLoading(true);
    const result = await reclaimAccountByKey(normalizeReclaimKey(key));
    setLoading(false);

    if (!result.ok) {
      if (result.error === "no_match") {
        setError("That key doesn't match any account. Check it and try again.");
      } else if (result.error === "unavailable") {
        setError("Recovery is temporarily unavailable on this server. Please try again later.");
      } else {
        setError("Could not restore this account. Please try again.");
      }
      return;
    }

    setRestored(result.nickname ?? null);
    toast.success(`Welcome back${result.nickname ? `, ${result.nickname}` : ""}!`);
    setTimeout(() => navigate("/rooms", { replace: true }), 800);
  };

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-primary/10 via-background to-accent/10">
      <header className="p-3">
        <Button variant="ghost" size="sm" onClick={() => navigate("/")} className="gap-1.5">
          <ArrowLeft className="h-4 w-4" /> Back
        </Button>
      </header>

      <main className="flex-1 flex items-center justify-center p-4">
        <Card className="w-full max-w-md border-border/60 shadow-xl">
          <CardHeader className="text-center">
            <div className="mx-auto mb-2 rounded-2xl bg-primary/10 p-3 w-fit">
              <KeyRound className="h-7 w-7 text-primary" />
            </div>
            <CardTitle>Restore your account</CardTitle>
            <CardDescription>
              Enter the 64-character recovery key you saved when you joined. No nickname needed.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form className="space-y-3" onSubmit={handleRestore}>
              <div className="space-y-1.5">
                <Label htmlFor="recovery-key">Recovery key</Label>
                <div className="relative">
                  <Input
                    id="recovery-key"
                    type={showKey ? "text" : "password"}
                    value={key}
                    onChange={(e) => setKey(e.target.value)}
                    placeholder="64 characters, e.g. 4f9a…"
                    autoComplete="off"
                    spellCheck={false}
                    className="pr-10 font-mono text-xs tracking-wide"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    aria-label={showKey ? "Hide key" : "Show key"}
                  >
                    {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Spaces and dashes are ignored. Your key was in the downloaded{" "}
                  <span className="font-mono">julia-recovery-*.txt</span> file.
                </p>
              </div>

              {error && (
                <Alert variant="destructive">
                  <AlertDescription className="text-xs">{error}</AlertDescription>
                </Alert>
              )}

              {restored && (
                <Alert>
                  <AlertDescription className="text-xs flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                    Restored <span className="font-semibold">{restored}</span> — taking you to the
                    rooms…
                  </AlertDescription>
                </Alert>
              )}

              <Button type="submit" className="w-full" disabled={loading || !key.trim()}>
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> Restoring…
                  </>
                ) : (
                  <>
                    <KeyRound className="h-4 w-4 mr-1.5" /> Restore my account
                  </>
                )}
              </Button>
            </form>

            <p className="text-[11px] text-muted-foreground text-center mt-4">
              No key?{" "}
              <Link to="/" className="underline hover:text-foreground">
                Join with a nickname
              </Link>
            </p>
          </CardContent>
        </Card>
      </main>
    </div>
  );
};

export default Recovery;
