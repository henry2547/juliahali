import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  Ban,
  Bookmark,
  CircleDot,
  Flag,
  Home,
  MessageSquare,
  RefreshCw,
  ScrollText,
  ShieldCheck,
  TrendingUp,
  Users,
  type LucideIcon,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { ModeratorGate } from "@/components/moderation/ModeratorGate";
import { ModeratorHeader } from "@/components/moderation/ModeratorHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { usePageMeta } from "@/hooks/usePageMeta";
import { formatMessageTime } from "@/utils/dateUtils";
import { toast } from "sonner";

interface Metric {
  label: string;
  value: number;
  icon: LucideIcon;
  tone: "primary" | "success" | "destructive" | "muted";
}

interface ReportJoinRow {
  id: string;
  reason: string;
  created_at: string;
  messages: { nickname: string | null; rooms: { name: string } | null } | null;
}

interface RecentReport {
  id: string;
  reason: string;
  created_at: string;
  message_nickname: string | null;
  room_name: string | null;
}

const TONES: Record<Metric["tone"], string> = {
  primary: "from-primary/15 to-primary/5 text-primary",
  success: "from-emerald-500/15 to-emerald-500/5 text-emerald-600 dark:text-emerald-400",
  destructive: "from-destructive/15 to-destructive/5 text-destructive",
  muted: "from-muted to-muted/40 text-foreground",
};

const MetricTile = ({ label, value, icon: Icon, tone }: Metric) => (
  <Card className="overflow-hidden border-border/60">
    <CardContent className={`p-4 bg-gradient-to-br ${TONES[tone]}`}>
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

const DashboardContent = () => {
  const [metrics, setMetrics] = useState<Metric[]>([]);
  const [topRooms, setTopRooms] = useState<Array<{ name: string; count: number }>>([]);
  const [recentReports, setRecentReports] = useState<RecentReport[]>([]);
  const [roomsCount, setRoomsCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);

  usePageMeta("Dashboard · Julia", "High-level Julia community metrics for moderators.");

  const load = useCallback(async () => {
    setLoading(true);
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const dayIso = startOfDay.toISOString();
    const activeSince = new Date(Date.now() - 5 * 60 * 1000).toISOString();

    const [
      { count: totalUsers },
      { count: online },
      { count: messagesToday },
      { count: totalMessages },
      { count: reportsToday },
      { count: openFlagged },
      { count: banned },
      { count: bookmarks },
      { data: rooms },
      { data: recentMsgs },
      { data: reports },
    ] = await Promise.all([
      supabase.from("users").select("*", { count: "exact", head: true }).eq("is_deleted", false),
      supabase
        .from("users")
        .select("*", { count: "exact", head: true })
        .gte("last_active", activeSince)
        .eq("is_deleted", false),
      supabase.from("messages").select("*", { count: "exact", head: true }).gte("created_at", dayIso),
      supabase.from("messages").select("*", { count: "exact", head: true }).eq("is_deleted", false),
      supabase
        .from("message_reports")
        .select("*", { count: "exact", head: true })
        .gte("created_at", dayIso),
      supabase
        .from("messages")
        .select("*", { count: "exact", head: true })
        .gt("report_count", 0)
        .eq("is_deleted", false),
      supabase.from("users").select("*", { count: "exact", head: true }).eq("is_deleted", true),
      supabase.from("bookmarks").select("*", { count: "exact", head: true }),
      supabase.from("rooms").select("id, name"),
      supabase
        .from("messages")
        .select("room_id")
        .gte("created_at", dayIso)
        .eq("is_deleted", false)
        .limit(2000),
      supabase
        .from("message_reports")
        .select("id, reason, created_at, messages(nickname, rooms(name))")
        .order("created_at", { ascending: false })
        .limit(5),
    ]);

    setMetrics([
      { label: "Online now", value: online ?? 0, icon: Activity, tone: "success" },
      { label: "Messages today", value: messagesToday ?? 0, icon: MessageSquare, tone: "primary" },
      { label: "Open reports", value: openFlagged ?? 0, icon: Flag, tone: "destructive" },
      { label: "Banned", value: banned ?? 0, icon: Ban, tone: "muted" },
      { label: "Total users", value: totalUsers ?? 0, icon: Users, tone: "primary" },
      { label: "All messages", value: totalMessages ?? 0, icon: MessageSquare, tone: "muted" },
      { label: "Reports today", value: reportsToday ?? 0, icon: Flag, tone: "destructive" },
      { label: "Bookmarks", value: bookmarks ?? 0, icon: Bookmark, tone: "success" },
    ]);

    setRoomsCount(rooms?.length ?? 0);

    if (rooms && recentMsgs) {
      const nameMap = new Map(rooms.map((r) => [r.id, r.name]));
      const counts = new Map<string, number>();
      for (const m of recentMsgs) counts.set(m.room_id, (counts.get(m.room_id) ?? 0) + 1);
      setTopRooms(
        Array.from(counts.entries())
          .map(([id, count]) => ({ name: nameMap.get(id) ?? "Unknown", count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 5)
      );
    } else {
      setTopRooms([]);
    }

    setRecentReports(
      ((reports ?? []) as unknown as ReportJoinRow[]).map((r) => ({
        id: r.id,
        reason: r.reason,
        created_at: r.created_at,
        message_nickname: r.messages?.nickname ?? null,
        room_name: r.messages?.rooms?.name ?? null,
      }))
    );

    setUpdatedAt(new Date());
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 20000);
    return () => clearInterval(timer);
  }, [load]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/30">
      <ModeratorHeader
        title="Dashboard"
        subtitle="Community health at a glance"
        actions={
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              void load();
              toast.success("Metrics refreshed");
            }}
            title="Refresh"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
        }
      />

      <main className="max-w-6xl mx-auto p-3 sm:p-4 space-y-4">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {metrics.map((m) => (
            <MetricTile key={m.label} {...m} />
          ))}
        </div>

        <div className="grid md:grid-cols-2 gap-3">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-primary" /> Busiest rooms today
              </CardTitle>
              <CardDescription className="text-xs">
                Live activity across {roomsCount} rooms
              </CardDescription>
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
                          <div
                            className="h-full bg-primary rounded-full transition-all"
                            style={{ width: `${pct}%` }}
                          />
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
                <Flag className="h-4 w-4 text-destructive" /> Latest reports
              </CardTitle>
              <CardDescription className="text-xs">
                Newest community flags across all rooms
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-0">
              {recentReports.length === 0 ? (
                <p className="text-xs text-muted-foreground py-2">No reports yet. Quiet and calm.</p>
              ) : (
                <ul className="divide-y">
                  {recentReports.map((r) => (
                    <li key={r.id} className="py-2 flex items-center gap-2 text-xs">
                      <Badge variant="destructive" className="h-5 gap-1 px-1.5 shrink-0">
                        <Flag className="h-3 w-3" />
                        {r.reason}
                      </Badge>
                      <span className="truncate">
                        {r.message_nickname ?? "Unknown"}
                        {r.room_name ? ` · ${r.room_name}` : ""}
                      </span>
                      <span className="ml-auto text-muted-foreground shrink-0">
                        {formatMessageTime(new Date(r.created_at))}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <Link to="/moderation-panel" className="block">
            <Card className="h-full hover:shadow-md transition-shadow border-border/60">
              <CardContent className="p-4 flex items-start gap-3">
                <div className="rounded-xl bg-primary/10 p-2">
                  <ShieldCheck className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="font-medium text-sm">Moderation panel</p>
                  <p className="text-xs text-muted-foreground">
                    Review reported messages, remove content and ban offenders.
                  </p>
                </div>
              </CardContent>
            </Card>
          </Link>
          <Link to="/logs" className="block">
            <Card className="h-full hover:shadow-md transition-shadow border-border/60">
              <CardContent className="p-4 flex items-start gap-3">
                <div className="rounded-xl bg-primary/10 p-2">
                  <ScrollText className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="font-medium text-sm">System logs</p>
                  <p className="text-xs text-muted-foreground">
                    Recent reports, bans, removals and joins in one timeline.
                  </p>
                </div>
              </CardContent>
            </Card>
          </Link>
        </div>

        <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
          <CircleDot className="h-2.5 w-2.5 text-emerald-500 animate-pulse" />
          Auto-refreshes every 20s
          {updatedAt ? ` · last updated ${formatMessageTime(updatedAt)}` : ""}
        </p>
      </main>
    </div>
  );
};

const Dashboard = () => (
  <ModeratorGate>
    <DashboardContent />
  </ModeratorGate>
);

export default Dashboard;
