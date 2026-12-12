import { useCallback, useState, useEffect, useMemo } from "react";
import { UserAvatar } from "@/components/UserAvatar";
import { UserProfileDialog } from "@/components/UserProfileDialog";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import {
  ShieldCheck,
  Trash2,
  Ban,
  Flag,
  RefreshCw,
  LogOut,
  Users,
  MessageSquare,
  Activity,
  Undo2,
  Search,
  CircleDot,
  Bookmark,
  Home,
  Sparkles,
  Clock,
  TrendingUp,
  Radio,
  Filter,
} from "lucide-react";
import { formatMessageTime, formatMessageDate } from "@/utils/dateUtils";
import { usePageMeta } from "@/hooks/usePageMeta";
import { ModeratorNav } from "@/components/moderation/ModeratorHeader";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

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

interface UserRow {
  id: string;
  nickname: string;
  is_deleted: boolean;
  last_active: string | null;
  created_at: string;
  expires_at: string | null;
}

interface ReportRow {
  id: string;
  message_id: string;
  reporter_id: string;
  reason: string;
  created_at: string;
  message_text: string | null;
  message_nickname: string | null;
  room_id: string | null;
  room_name: string | null;
  is_deleted: boolean;
}

const StatCard = ({
  icon: Icon,
  label,
  value,
  tone = "primary",
}: {
  icon: any;
  label: string;
  value: number | string;
  tone?: "primary" | "destructive" | "success" | "muted";
}) => {
  const toneClass = {
    primary: "from-primary/15 to-primary/5 text-primary",
    destructive: "from-destructive/15 to-destructive/5 text-destructive",
    success: "from-emerald-500/15 to-emerald-500/5 text-emerald-600 dark:text-emerald-400",
    muted: "from-muted to-muted/40 text-foreground",
  }[tone];
  return (
    <Card className="overflow-hidden border-border/60">
      <CardContent className={`p-4 bg-gradient-to-br ${toneClass}`}>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-wide opacity-80">{label}</p>
            <p className="text-2xl font-bold mt-1 text-foreground">{value}</p>
          </div>
          <div className="rounded-full p-2 bg-background/60">
            <Icon className="h-5 w-5" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

const Moderation = () => {
  const navigate = useNavigate();
  const [authChecked, setAuthChecked] = useState(false);
  const [isMod, setIsMod] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [tab, setTab] = useState("overview");
  const [messages, setMessages] = useState<FlaggedMessage[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [inspectUserId, setInspectUserId] = useState<string | null>(null);
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [rooms, setRooms] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [onlineCount, setOnlineCount] = useState(0);
  const [totalMessages, setTotalMessages] = useState(0);
  const [totalUsers, setTotalUsers] = useState(0);
  const [messagesToday, setMessagesToday] = useState(0);
  const [reportsToday, setReportsToday] = useState(0);
  const [bookmarksCount, setBookmarksCount] = useState(0);
  const [roomsCount, setRoomsCount] = useState(0);
  const [topRooms, setTopRooms] = useState<Array<{ name: string; count: number }>>([]);

  // Filters for the Recent reports incident feed
  const [reportRoomFilter, setReportRoomFilter] = useState<string>("all");
  const [reportReasonFilter, setReportReasonFilter] = useState<string>("all");
  const [reportRangeFilter, setReportRangeFilter] = useState<string>("24h");

  usePageMeta(
    "Moderation · Julia",
    "Private moderation dashboard for Julia community staff."
  );

  const checkRole = useCallback(async (): Promise<boolean> => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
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
      // Never leave the screen stuck on "Loading…" when the check fails.
      setAuthChecked(true);
    }
  }, []);

  useEffect(() => {
    void checkRole();
  }, [checkRole]);

  const loadFlagged = async () => {
    const { data, error } = await supabase
      .from("messages")
      .select("id, text, nickname, user_id, room_id, created_at, report_count, is_deleted")
      .gt("report_count", 0)
      .order("report_count", { ascending: false })
      .limit(200);
    if (error) toast.error("Failed to load flagged messages");
    else setMessages((data ?? []) as FlaggedMessage[]);
  };

  const loadUsers = async () => {
    const { data, error } = await supabase
      .from("users")
      .select("id, nickname, is_deleted, last_active, created_at, expires_at")
      .order("last_active", { ascending: false, nullsFirst: false })
      .limit(500);
    if (error) toast.error("Failed to load users");
    else setUsers((data ?? []) as UserRow[]);
  };

  const loadStats = async () => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const dayIso = startOfDay.toISOString();
    const activeSince = new Date(Date.now() - 5 * 60 * 1000).toISOString();

    const [
      { count: msgCount },
      { count: onlineC },
      { count: usersC },
      { count: msgTodayC },
      { count: reportsTodayC },
      { count: bookmarksC },
      { data: roomsData },
      { data: recentMsgs },
    ] = await Promise.all([
      supabase.from("messages").select("*", { count: "exact", head: true }).eq("is_deleted", false),
      supabase.from("users").select("*", { count: "exact", head: true }).gte("last_active", activeSince).eq("is_deleted", false),
      supabase.from("users").select("*", { count: "exact", head: true }).eq("is_deleted", false),
      supabase.from("messages").select("*", { count: "exact", head: true }).gte("created_at", dayIso),
      supabase.from("message_reports").select("*", { count: "exact", head: true }).gte("created_at", dayIso),
      supabase.from("bookmarks").select("*", { count: "exact", head: true }),
      supabase.from("rooms").select("id, name"),
      supabase.from("messages").select("room_id").gte("created_at", dayIso).eq("is_deleted", false).limit(2000),
    ]);

    setTotalMessages(msgCount ?? 0);
    setOnlineCount(onlineC ?? 0);
    setTotalUsers(usersC ?? 0);
    setMessagesToday(msgTodayC ?? 0);
    setReportsToday(reportsTodayC ?? 0);
    setBookmarksCount(bookmarksC ?? 0);
    setRoomsCount(roomsData?.length ?? 0);
    if (roomsData) setRooms(roomsData);

    if (roomsData && recentMsgs) {
      const nameMap = new Map(roomsData.map((r) => [r.id, r.name]));
      const counts = new Map<string, number>();
      for (const m of recentMsgs) {
        counts.set(m.room_id, (counts.get(m.room_id) ?? 0) + 1);
      }
      const top = Array.from(counts.entries())
        .map(([id, count]) => ({ name: nameMap.get(id) ?? "Unknown", count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);
      setTopRooms(top);
    }
  };

  const loadReports = async () => {
    const { data, error } = await supabase
      .from("message_reports")
      .select(
        "id, message_id, reporter_id, reason, created_at, messages!inner(text, nickname, room_id, is_deleted, rooms(name))"
      )
      .order("created_at", { ascending: false })
      .limit(300);
    if (error) {
      toast.error("Failed to load reports");
      return;
    }
    const rows: ReportRow[] = (data ?? []).map((r: any) => ({
      id: r.id,
      message_id: r.message_id,
      reporter_id: r.reporter_id,
      reason: r.reason,
      created_at: r.created_at,
      message_text: r.messages?.text ?? null,
      message_nickname: r.messages?.nickname ?? null,
      room_id: r.messages?.room_id ?? null,
      room_name: r.messages?.rooms?.name ?? null,
      is_deleted: r.messages?.is_deleted ?? false,
    }));
    setReports(rows);
  };


  const refreshAll = async () => {
    setLoading(true);
    await Promise.all([loadFlagged(), loadUsers(), loadStats(), loadReports()]);
    setLoading(false);
  };

  useEffect(() => {
    if (!isMod) return;
    void refreshAll();

    const channel = supabase
      .channel("mod-dashboard")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "messages" },
        (payload) => {
          const next = (payload.new ?? payload.old) as FlaggedMessage | undefined;
          if (!next) return;
          setMessages((prev) => {
            if (payload.eventType === "DELETE") return prev.filter((m) => m.id !== next.id);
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
          if (payload.eventType === "INSERT") {
            setTotalMessages((c) => c + 1);
          }
          // Keep the report feed's cached message text/deletion state fresh.
          if (payload.eventType === "UPDATE" && next) {
            setReports((prev) =>
              prev.map((r) =>
                r.message_id === next.id
                  ? { ...r, message_text: next.text ?? r.message_text, is_deleted: next.is_deleted }
                  : r
              )
            );
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "message_reports" },
        (payload) => {
          if (payload.eventType === "INSERT") {
            void loadFlagged();
            void loadReports();
            setReportsToday((c) => c + 1);
            const nick = (payload.new as any)?.reason ?? "report";
            toast.warning(`New report received (${nick})`, { duration: 3500 });
          } else if (payload.eventType === "DELETE") {
            const old = payload.old as { id?: string; message_id?: string } | undefined;
            setReports((prev) =>
              prev.filter((r) =>
                old?.id ? r.id !== old.id : old?.message_id ? r.message_id !== old.message_id : true
              )
            );
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "users" },
        (payload) => {
          const next = (payload.new ?? payload.old) as UserRow | undefined;
          if (!next) return;
          setUsers((prev) => {
            const idx = prev.findIndex((u) => u.id === next.id);
            if (payload.eventType === "DELETE") return prev.filter((u) => u.id !== next.id);
            if (idx >= 0) {
              const copy = [...prev];
              copy[idx] = { ...copy[idx], ...next };
              return copy;
            }
            return [next, ...prev];
          });
        }
      )
      .subscribe();

    const statsTimer = setInterval(loadStats, 15000);
    return () => {
      supabase.removeChannel(channel);
      clearInterval(statsTimer);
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
    const granted = await checkRole();
    setSigningIn(false);
    if (!granted) {
      setAccessError("This account signed in but has no moderator role.");
    }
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
  };
  const dismiss = async (id: string) => {
    const { error } = await supabase.rpc("mod_dismiss_reports", { p_message_id: id });
    if (error) return toast.error(error.message);
    toast.success("Reports cleared");
  };
  const ban = async (userId: string, nickname?: string) => {
    const reasonRaw = window.prompt(
      `Ban ${nickname ?? "user"}?\n\nReason code (harassment, spam, hate, nsfw, impersonation, other) — leave blank to skip:`,
      "other"
    );
    if (reasonRaw === null) return; // cancel
    const reason = reasonRaw.trim().toLowerCase() || null;
    const hoursRaw = window.prompt("Ban duration in hours (blank = permanent):", "24");
    if (hoursRaw === null) return;
    const hours = hoursRaw.trim() === "" ? null : Number(hoursRaw);
    const until =
      hours && Number.isFinite(hours) && hours > 0
        ? new Date(Date.now() + hours * 3_600_000).toISOString()
        : null;

    const { error } = await supabase.rpc("mod_ban_user", {
      p_user_id: userId,
      p_reason: reason,
      p_until: until,
    } as any);
    if (error) return toast.error(error.message);

    // Real-time severance: instantly tell the user's open tabs to flip to the Banned screen.
    try {
      const ch = supabase.channel("user-events");
      await ch.subscribe();
      await ch.send({
        type: "broadcast",
        event: "FORCE_EXIT",
        payload: { targetUid: userId, reason, until },
      });
      setTimeout(() => supabase.removeChannel(ch), 1000);
    } catch { /* non-fatal — DB UPDATE listener still picks it up */ }
    toast.success(`User banned${until ? ` until ${new Date(until).toLocaleString()}` : " permanently"}`);
  };
  const unban = async (userId: string, nickname?: string) => {
    const { error } = await supabase.rpc("mod_unban_user", { p_user_id: userId });
    if (error) return toast.error(error.message);
    toast.success(`${nickname ?? "User"} restored`);
  };

  const bannedUsers = useMemo(() => users.filter((u) => u.is_deleted), [users]);
  const flaggedCount = messages.filter((m) => !m.is_deleted).length;
  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => u.nickname.toLowerCase().includes(q));
  }, [users, search]);

  if (!authChecked) {
    return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Loading…</div>;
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
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/30">
      <header className="sticky top-0 z-10 border-b bg-background/80 backdrop-blur">
        <div className="max-w-6xl mx-auto flex items-center justify-between p-3">
          <div className="flex items-center gap-2">
            <div className="rounded-xl bg-primary/10 p-1.5">
              <ShieldCheck className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h1 className="font-semibold leading-none">Admin Dashboard</h1>
              <p className="text-[11px] text-muted-foreground flex items-center gap-1 mt-0.5">
                <CircleDot className="h-2.5 w-2.5 text-emerald-500 animate-pulse" />
                Live · synced in real time
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" onClick={refreshAll} title="Refresh">
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </Button>
            <Button variant="ghost" size="icon" onClick={handleSignOut} title="Sign out">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <div className="max-w-6xl mx-auto px-3 pb-2">
          <ModeratorNav />
        </div>
      </header>

      <main className="max-w-6xl mx-auto p-3 sm:p-4 space-y-4">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <StatCard icon={Activity} label="Online now" value={onlineCount} tone="success" />
          <StatCard icon={MessageSquare} label="Messages today" value={messagesToday} tone="primary" />
          <StatCard icon={Flag} label="Flagged" value={flaggedCount} tone="destructive" />
          <StatCard icon={Ban} label="Banned" value={bannedUsers.length} tone="muted" />
          <StatCard icon={Users} label="Total users" value={totalUsers} tone="primary" />
          <StatCard icon={MessageSquare} label="All messages" value={totalMessages} tone="muted" />
          <StatCard icon={Flag} label="Reports today" value={reportsToday} tone="destructive" />
          <StatCard icon={Bookmark} label="Bookmarks" value={bookmarksCount} tone="success" />
        </div>

        <div className="grid md:grid-cols-2 gap-3">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-primary" /> Busiest rooms today
              </CardTitle>
              <CardDescription className="text-xs">Live activity across {roomsCount} rooms</CardDescription>
            </CardHeader>
            <CardContent className="pt-0">
              {topRooms.length === 0 ? (
                <p className="text-xs text-muted-foreground py-2">No activity yet today.</p>
              ) : (
                <ul className="space-y-1.5">
                  {topRooms.map((r) => {
                    const max = topRooms[0]?.count || 1;
                    const pct = Math.round((r.count / max) * 100);
                    return (
                      <li key={r.name} className="text-xs">
                        <div className="flex justify-between mb-0.5">
                          <span className="font-medium flex items-center gap-1">
                            <Home className="h-3 w-3 text-muted-foreground" />
                            {r.name}
                          </span>
                          <span className="text-muted-foreground">{r.count} msgs</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                          <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${pct}%` }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" /> About Julia
              </CardTitle>
              <CardDescription className="text-xs">Supportive Conversations. Safe Spaces.</CardDescription>
            </CardHeader>
            <CardContent className="pt-0 space-y-2 text-xs text-muted-foreground">
              <p className="flex items-center gap-2">
                <Clock className="h-3.5 w-3.5" />
                Messages auto-expire after <span className="font-semibold text-foreground">3 days</span>.
              </p>
              <p className="flex items-center gap-2">
                <ShieldCheck className="h-3.5 w-3.5" />
                Anonymous by design — nicknames reclaimable per device.
              </p>
              <p className="flex items-center gap-2">
                <CircleDot className="h-3 w-3 text-emerald-500 animate-pulse" />
                Realtime chat, whispers &amp; presence via Postgres broadcast.
              </p>
              <p className="flex items-center gap-2">
                <Flag className="h-3.5 w-3.5" />
                Auto-blur on flagged content · community reporting · zero PII.
              </p>
            </CardContent>
          </Card>
        </div>

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="grid grid-cols-4 w-full max-w-lg">
            <TabsTrigger value="overview"><Flag className="h-4 w-4 mr-1" />Flagged</TabsTrigger>
            <TabsTrigger value="feed"><Radio className="h-4 w-4 mr-1" />Live feed</TabsTrigger>
            <TabsTrigger value="users"><Users className="h-4 w-4 mr-1" />Users</TabsTrigger>
            <TabsTrigger value="banned"><Ban className="h-4 w-4 mr-1" />Banned</TabsTrigger>
          </TabsList>

          <TabsContent value="feed" className="space-y-2 mt-3">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Radio className="h-4 w-4 text-primary animate-pulse" /> Recent reports
                </CardTitle>
                <CardDescription className="text-xs flex items-center gap-1">
                  <CircleDot className="h-2.5 w-2.5 text-emerald-500 animate-pulse" />
                  Live incident feed · updates instantly
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-0 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <Label className="text-[10px] uppercase tracking-wide text-muted-foreground flex items-center gap-1">
                      <Filter className="h-3 w-3" /> Room
                    </Label>
                    <Select value={reportRoomFilter} onValueChange={setReportRoomFilter}>
                      <SelectTrigger className="h-8 text-xs mt-1"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All rooms</SelectItem>
                        {rooms.map((r) => (
                          <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-[10px] uppercase tracking-wide text-muted-foreground">Reason</Label>
                    <Select value={reportReasonFilter} onValueChange={setReportReasonFilter}>
                      <SelectTrigger className="h-8 text-xs mt-1"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All reasons</SelectItem>
                        {Array.from(new Set(reports.map((r) => r.reason))).map((r) => (
                          <SelectItem key={r} value={r}>{r}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-[10px] uppercase tracking-wide text-muted-foreground">Time range</Label>
                    <Select value={reportRangeFilter} onValueChange={setReportRangeFilter}>
                      <SelectTrigger className="h-8 text-xs mt-1"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1h">Last hour</SelectItem>
                        <SelectItem value="24h">Last 24 hours</SelectItem>
                        <SelectItem value="7d">Last 7 days</SelectItem>
                        <SelectItem value="all">All time</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </CardContent>
            </Card>

            {(() => {
              const now = Date.now();
              const rangeMs: Record<string, number> = {
                "1h": 60 * 60 * 1000,
                "24h": 24 * 60 * 60 * 1000,
                "7d": 7 * 24 * 60 * 60 * 1000,
              };
              const filtered = reports.filter((r) => {
                if (reportRoomFilter !== "all" && r.room_id !== reportRoomFilter) return false;
                if (reportReasonFilter !== "all" && r.reason !== reportReasonFilter) return false;
                if (reportRangeFilter !== "all") {
                  const cutoff = now - (rangeMs[reportRangeFilter] ?? 0);
                  if (new Date(r.created_at).getTime() < cutoff) return false;
                }
                return true;
              });
              if (filtered.length === 0) {
                return (
                  <Card>
                    <CardContent className="py-10 text-center text-sm text-muted-foreground">
                      No reports match these filters.
                    </CardContent>
                  </Card>
                );
              }
              return filtered.map((r) => (
                <Card key={r.id} className={`transition-all ${r.is_deleted ? "opacity-60" : "hover:shadow-md"}`}>
                  <CardContent className="p-3 space-y-2">
                    <div className="flex items-center gap-2 text-xs flex-wrap">
                      <Badge variant="destructive" className="h-5 gap-1 px-1.5">
                        <Flag className="h-3 w-3" />{r.reason}
                      </Badge>
                      {r.room_name && (
                        <Badge variant="outline" className="h-5 gap-1 px-1.5">
                          <Home className="h-3 w-3" />{r.room_name}
                        </Badge>
                      )}
                      {r.is_deleted && <Badge variant="outline">removed</Badge>}
                      <span className="text-muted-foreground ml-auto">
                        {formatMessageDate(new Date(r.created_at))} · {formatMessageTime(new Date(r.created_at))}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Reported message from <span className="font-medium text-foreground">{r.message_nickname ?? "unknown"}</span>
                    </p>
                    <p className="text-sm break-words whitespace-pre-wrap">
                      {r.is_deleted
                        ? <span className="italic opacity-70">message removed</span>
                        : (r.message_text ?? <span className="italic opacity-70">(no content)</span>)}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <Button size="sm" variant="outline" onClick={() => dismiss(r.message_id)}>Dismiss</Button>
                      {!r.is_deleted && (
                        <Button size="sm" variant="secondary" onClick={() => softDelete(r.message_id)}>
                          <Trash2 className="h-3.5 w-3.5 mr-1" />Remove
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ));
            })()}
          </TabsContent>



          <TabsContent value="overview" className="space-y-2 mt-3">
            {messages.length === 0 ? (
              <Card><CardContent className="py-12 text-center text-sm text-muted-foreground">
                Nothing flagged. Community is quiet ✨
              </CardContent></Card>
            ) : messages.map((m) => (
              <Card key={m.id} className={`transition-all ${m.is_deleted ? "opacity-60" : "hover:shadow-md"}`}>
                <CardContent className="p-3 space-y-2">
                  <div className="flex items-center gap-2 text-xs flex-wrap">
                    <span className="font-semibold">{m.nickname}</span>
                    <Badge variant="destructive" className="h-5 gap-1 px-1.5">
                      <Flag className="h-3 w-3" />{m.report_count}
                    </Badge>
                    {m.is_deleted && <Badge variant="outline">removed</Badge>}
                    <span className="text-muted-foreground ml-auto">
                      {formatMessageTime(new Date(m.created_at))}
                    </span>
                  </div>
                  <p className="text-sm break-words whitespace-pre-wrap">
                    {m.is_deleted ? <span className="italic opacity-70">message removed</span> : m.text}
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button size="sm" variant="outline" onClick={() => dismiss(m.id)}>Dismiss</Button>
                    {!m.is_deleted && (
                      <Button size="sm" variant="secondary" onClick={() => softDelete(m.id)}>
                        <Trash2 className="h-3.5 w-3.5 mr-1" />Remove
                      </Button>
                    )}
                    <Button size="sm" variant="destructive" onClick={() => ban(m.user_id, m.nickname)}>
                      <Ban className="h-3.5 w-3.5 mr-1" />Ban
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </TabsContent>

          <TabsContent value="users" className="space-y-2 mt-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search nickname…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <Card>
              <CardContent className="p-0 divide-y">
                {filteredUsers.length === 0 && (
                  <p className="text-center text-sm text-muted-foreground py-8">No users found.</p>
                )}
                {filteredUsers.map((u) => {
                  const isOnline =
                    u.last_active && Date.now() - new Date(u.last_active).getTime() < 5 * 60 * 1000;
                  return (
                    <div key={u.id} className="flex items-center justify-between gap-2 p-3 hover:bg-muted/40">
                      <button
                        className="flex items-center gap-3 min-w-0 text-left flex-1"
                        onClick={() => setInspectUserId(u.id)}
                        title="View user details"
                      >
                        <UserAvatar
                          nickname={u.nickname}
                          size="sm"
                          isDeleted={u.is_deleted}
                          online={!!isOnline}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className={`font-medium text-sm ${u.is_deleted ? "text-destructive line-through" : ""}`}>
                              {u.nickname}
                            </span>
                            {isOnline && !u.is_deleted && (
                              <span className="flex items-center gap-1 text-[10px] text-emerald-600 dark:text-emerald-400">
                                <CircleDot className="h-2 w-2" /> online
                              </span>
                            )}
                            {u.is_deleted && <Badge variant="destructive" className="h-4 text-[10px]">banned</Badge>}
                          </div>
                          <p className="text-[11px] text-muted-foreground truncate">
                            joined {new Date(u.created_at).toLocaleDateString()} · last active{" "}
                            {u.last_active ? formatMessageTime(new Date(u.last_active)) : "—"}
                          </p>
                        </div>
                      </button>
                      {u.is_deleted ? (
                        <Button size="sm" variant="outline" onClick={() => unban(u.id, u.nickname)}>
                          <Undo2 className="h-3.5 w-3.5 mr-1" />Unban
                        </Button>
                      ) : (
                        <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive"
                          onClick={() => ban(u.id, u.nickname)}>
                          <Ban className="h-3.5 w-3.5 mr-1" />Ban
                        </Button>
                      )}
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="banned" className="space-y-2 mt-3">
            <Card>
              <CardContent className="p-0 divide-y">
                {bannedUsers.length === 0 ? (
                  <p className="text-center text-sm text-muted-foreground py-8">
                    No banned users right now.
                  </p>
                ) : bannedUsers.map((u) => (
                  <div key={u.id} className="flex items-center justify-between p-3 hover:bg-muted/40">
                    <div>
                      <p className="font-medium text-sm text-destructive line-through">{u.nickname}</p>
                      <p className="text-[11px] text-muted-foreground">
                        banned · last active {u.last_active ? formatMessageTime(new Date(u.last_active)) : "—"}
                      </p>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => unban(u.id, u.nickname)}>
                      <Undo2 className="h-3.5 w-3.5 mr-1" />Unban
                    </Button>
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>

      <UserProfileDialog
        open={!!inspectUserId}
        onOpenChange={(o) => !o && setInspectUserId(null)}
        userId={inspectUserId}
        moderatorView
      />
    </div>
  );
};

export default Moderation;
