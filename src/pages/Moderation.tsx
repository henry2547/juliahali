import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { ShieldCheck, Trash2, Ban, Flag, RefreshCw, LogOut } from "lucide-react";
import { formatMessageTime } from "@/utils/dateUtils";

interface FlaggedMessage {
  id: string;
  text: string;
  nickname: string;
  user_id: string;
  room_id: string;
  created_at: string;
  report_count: number;
  is_deleted: boolean;
}

const Moderation = () => {
  const navigate = useNavigate();
  const [authChecked, setAuthChecked] = useState(false);
  const [isMod, setIsMod] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [messages, setMessages] = useState<FlaggedMessage[]>([]);
  const [loading, setLoading] = useState(false);

  const checkRole = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setIsMod(false);
      setAuthChecked(true);
      return;
    }
    const { data } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .eq("role", "moderator")
      .maybeSingle();
    setIsMod(!!data);
    setAuthChecked(true);
  };

  useEffect(() => {
    void checkRole();
  }, []);

  const loadFlagged = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("messages")
      .select("id, text, nickname, user_id, room_id, created_at, report_count, is_deleted")
      .gt("report_count", 0)
      .order("report_count", { ascending: false })
      .limit(100);
    if (error) toast.error("Failed to load flagged messages");
    else setMessages((data ?? []) as FlaggedMessage[]);
    setLoading(false);
  };

  useEffect(() => {
    if (!isMod) return;
    void loadFlagged();

    const channel = supabase
      .channel("mod-dashboard")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "messages" },
        (payload) => {
          const next = (payload.new ?? payload.old) as FlaggedMessage | undefined;
          if (!next) return;
          setMessages((prev) => {
            if (payload.eventType === "DELETE") {
              return prev.filter((m) => m.id !== next.id);
            }
            const idx = prev.findIndex((m) => m.id === next.id);
            const merged = { ...(prev[idx] ?? {}), ...next } as FlaggedMessage;
            if ((merged.report_count ?? 0) <= 0) {
              return idx >= 0 ? prev.filter((m) => m.id !== next.id) : prev;
            }
            if (idx >= 0) {
              const copy = [...prev];
              copy[idx] = merged;
              return copy;
            }
            return [merged, ...prev];
          });
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "message_reports" },
        () => {
          void loadFlagged();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [isMod]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setSigningIn(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      toast.error(error.message);
      setSigningIn(false);
      return;
    }
    await checkRole();
    setSigningIn(false);
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setIsMod(false);
    navigate("/");
  };

  const softDelete = async (id: string) => {
    const { error } = await supabase.rpc("mod_soft_delete_message", { p_message_id: id });
    if (error) return toast.error(error.message);
    toast.success("Message removed");
    setMessages((m) => m.map((x) => (x.id === id ? { ...x, is_deleted: true, text: "" } : x)));
  };

  const dismiss = async (id: string) => {
    const { error } = await supabase.rpc("mod_dismiss_reports", { p_message_id: id });
    if (error) return toast.error(error.message);
    toast.success("Reports cleared");
    setMessages((m) => m.filter((x) => x.id !== id));
  };

  const ban = async (userId: string) => {
    if (!confirm("Ban this user? Their account will be deleted and nickname freed.")) return;
    const { error } = await supabase.rpc("mod_ban_user", { p_user_id: userId });
    if (error) return toast.error(error.message);
    toast.success("User banned");
    void loadFlagged();
  };

  if (!authChecked) {
    return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Loading…</div>;
  }

  if (!isMod) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-primary/5 via-background to-accent/5">
        <Card className="w-full max-w-sm">
          <CardHeader className="text-center">
            <div className="mx-auto mb-2 rounded-full bg-primary/10 p-3 w-fit">
              <ShieldCheck className="h-7 w-7 text-primary" />
            </div>
            <CardTitle>Moderator Sign In</CardTitle>
            <CardDescription>Restricted area for trusted moderators only.</CardDescription>
          </CardHeader>
          <CardContent>
            <form className="space-y-3" onSubmit={handleSignIn}>
              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
              </div>
              <Button type="submit" className="w-full" disabled={signingIn}>
                {signingIn ? "Signing in…" : "Sign in"}
              </Button>
              <p className="text-[11px] text-muted-foreground text-center">
                Need access? Contact an admin to grant the moderator role.
              </p>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-10 border-b bg-background/80 backdrop-blur">
        <div className="max-w-4xl mx-auto flex items-center justify-between p-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            <h1 className="font-semibold">Moderation Panel</h1>
          </div>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" onClick={loadFlagged} title="Refresh">
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </Button>
            <Button variant="ghost" size="icon" onClick={handleSignOut} title="Sign out">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto p-3 space-y-2">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-sm font-medium text-muted-foreground">
            Flagged messages ({messages.length})
          </h2>
        </div>

        {messages.length === 0 ? (
          <p className="text-center text-sm text-muted-foreground py-12">
            Nothing flagged. ✨
          </p>
        ) : (
          messages.map((m) => (
            <Card key={m.id} className={m.is_deleted ? "opacity-60" : ""}>
              <CardContent className="p-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold">{m.nickname}</span>
                      <Badge variant="destructive" className="h-5 gap-1 px-1.5">
                        <Flag className="h-3 w-3" />
                        {m.report_count}
                      </Badge>
                      {m.is_deleted && <Badge variant="outline">removed</Badge>}
                      <span className="text-muted-foreground">
                        {formatMessageTime(new Date(m.created_at))}
                      </span>
                    </div>
                    <p className="text-sm mt-1 break-words whitespace-pre-wrap">
                      {m.is_deleted ? <span className="italic opacity-70">message removed</span> : m.text}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => dismiss(m.id)}>
                    Dismiss reports
                  </Button>
                  {!m.is_deleted && (
                    <Button size="sm" variant="secondary" onClick={() => softDelete(m.id)}>
                      <Trash2 className="h-3.5 w-3.5 mr-1" />
                      Remove message
                    </Button>
                  )}
                  <Button size="sm" variant="destructive" onClick={() => ban(m.user_id)}>
                    <Ban className="h-3.5 w-3.5 mr-1" />
                    Ban user
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </main>
    </div>
  );
};

export default Moderation;
