import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Ban,
  CircleDot,
  Flag,
  Info,
  RefreshCw,
  Search,
  Trash2,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { ModeratorGate } from "@/components/moderation/ModeratorGate";
import { ModeratorHeader } from "@/components/moderation/ModeratorHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { usePageMeta } from "@/hooks/usePageMeta";
import { formatMessageTime } from "@/utils/dateUtils";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

type LogLevel = "info" | "warn" | "error";

interface ReportJoinRow {
  id: string;
  reason: string;
  created_at: string;
  messages: { nickname: string | null; rooms: { name: string } | null } | null;
}

interface RemovedMessageRow {
  id: string;
  nickname: string;
  created_at: string;
  rooms: { name: string } | null;
}

interface BannedUserRow {
  id: string;
  nickname: string;
  ban_reason: string | null;
  ban_until: string | null;
  last_active: string | null;
}

interface JoinedUserRow {
  id: string;
  nickname: string;
  created_at: string;
}

interface RoomRow {
  id: string;
  name: string;
  created_at: string;
}

interface LogEntry {
  id: string;
  at: string;
  level: LogLevel;
  source: string;
  message: string;
  detail?: string;
}

const LEVEL_STYLES: Record<LogLevel, { badge: string; icon: LucideIcon; label: string }> = {
  info: { badge: "border-sky-500/40 text-sky-600 dark:text-sky-400", icon: Info, label: "info" },
  warn: {
    badge: "border-amber-500/40 text-amber-600 dark:text-amber-400",
    icon: AlertTriangle,
    label: "warn",
  },
  error: {
    badge: "border-destructive/40 text-destructive",
    icon: Ban,
    label: "alert",
  },
};

const SystemLogsContent = () => {
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [level, setLevel] = useState<"all" | LogLevel>("all");
  const [search, setSearch] = useState("");
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);

  usePageMeta("System logs · Julia", "Recent Julia moderation and application activity.");

  const load = useCallback(async () => {
    setLoading(true);

    const [{ data: reports }, { data: removed }, { data: banned }, { data: joined }, { data: rooms }] =
      await Promise.all([
        supabase
          .from("message_reports")
          .select("id, reason, created_at, messages(nickname, rooms(name))")
          .order("created_at", { ascending: false })
          .limit(120),
        supabase
          .from("messages")
          .select("id, nickname, created_at, rooms(name)")
          .eq("is_deleted", true)
          .order("created_at", { ascending: false })
          .limit(80),
        supabase
          .from("users")
          .select("id, nickname, ban_reason, ban_until, last_active")
          .eq("is_deleted", true)
          .order("last_active", { ascending: false, nullsFirst: false })
          .limit(60),
        supabase
          .from("users")
          .select("id, nickname, created_at")
          .order("created_at", { ascending: false })
          .limit(80),
        supabase.from("rooms").select("id, name, created_at"),
      ]);

    const next: LogEntry[] = [];

    for (const r of (reports ?? []) as unknown as ReportJoinRow[]) {
      const room = r.messages?.rooms?.name;
      next.push({
        id: `report-${r.id}`,
        at: r.created_at,
        level: "warn",
        source: "report",
        message: `Message reported — ${r.reason}`,
        detail: `${r.messages?.nickname ?? "unknown"}${room ? ` in ${room}` : ""}`,
      });
    }

    for (const m of (removed ?? []) as unknown as RemovedMessageRow[]) {
      next.push({
        id: `removed-${m.id}`,
        at: m.created_at,
        level: "warn",
        source: "message",
        message: "Message removed from a room",
        detail: `${m.nickname}${m.rooms?.name ? ` in ${m.rooms.name}` : ""}`,
      });
    }

    for (const u of (banned ?? []) as unknown as BannedUserRow[]) {
      next.push({
        id: `ban-${u.id}`,
        at: u.last_active ?? new Date(0).toISOString(),
        level: "error",
        source: "ban",
        message: "User banned",
        detail: [
          u.nickname,
          u.ban_reason,
          u.ban_until ? `until ${new Date(u.ban_until).toLocaleString()}` : "permanent",
        ]
          .filter(Boolean)
          .join(" · "),
      });
    }

    for (const u of (joined ?? []) as unknown as JoinedUserRow[]) {
      next.push({
        id: `join-${u.id}`,
        at: u.created_at,
        level: "info",
        source: "join",
        message: "New nickname joined",
        detail: u.nickname,
      });
    }

    for (const room of (rooms ?? []) as unknown as RoomRow[]) {
      next.push({
        id: `room-${room.id}`,
        at: room.created_at,
        level: "info",
        source: "room",
        message: "Room available",
        detail: room.name,
      });
    }

    next.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
    setEntries(next.slice(0, 300));
    setUpdatedAt(new Date());
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 20000);
    return () => clearInterval(timer);
  }, [load]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (level !== "all" && e.level !== level) return false;
      if (!q) return true;
      return `${e.message} ${e.detail ?? ""} ${e.source}`.toLowerCase().includes(q);
    });
  }, [entries, level, search]);

  const counts = useMemo(
    () => ({
      all: entries.length,
      info: entries.filter((e) => e.level === "info").length,
      warn: entries.filter((e) => e.level === "warn").length,
      error: entries.filter((e) => e.level === "error").length,
    }),
    [entries]
  );

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/30">
      <ModeratorHeader
        title="System logs"
        subtitle="Application activity and moderation events"
        actions={
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              void load();
              toast.success("Logs refreshed");
            }}
            title="Refresh"
          >
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
          </Button>
        }
      />

      <main className="max-w-6xl mx-auto p-3 sm:p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
          <div className="flex items-center gap-1 overflow-x-auto">
            {(["all", "error", "warn", "info"] as const).map((l) => (
              <Button
                key={l}
                size="sm"
                variant={level === l ? "default" : "outline"}
                className="h-7 px-2.5 text-xs capitalize"
                onClick={() => setLevel(l)}
              >
                {l === "all" ? "All" : LEVEL_STYLES[l].label}
                <span className="ml-1 opacity-70">{counts[l]}</span>
              </Button>
            ))}
          </div>
          <div className="relative sm:ml-auto sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search logs…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-8 text-xs"
            />
          </div>
        </div>

        <Card>
          <CardContent className="p-0">
            {visible.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">
                {loading ? "Loading logs…" : "No log entries match these filters."}
              </p>
            ) : (
              <ul className="divide-y">
                {visible.map((e) => {
                  const style = LEVEL_STYLES[e.level];
                  const Icon = style.icon;
                  return (
                    <li key={e.id} className="flex items-start gap-2 p-2.5 hover:bg-muted/40">
                      <Badge
                        variant="outline"
                        className={cn("h-5 gap-1 px-1.5 shrink-0 text-[10px]", style.badge)}
                      >
                        <Icon className="h-3 w-3" />
                        {style.label}
                      </Badge>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium leading-tight">{e.message}</p>
                        {e.detail && (
                          <p className="text-[11px] text-muted-foreground truncate">{e.detail}</p>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                          {e.source}
                        </p>
                        <p className="text-[10px] text-muted-foreground">
                          {formatMessageTime(new Date(e.at))}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <div className="flex items-center gap-2 flex-wrap text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1">
            <CircleDot className="h-2.5 w-2.5 text-emerald-500 animate-pulse" />
            Live view · auto-refreshes every 20s
          </span>
          {updatedAt && <span>· last updated {formatMessageTime(updatedAt)}</span>}
          <span className="flex items-center gap-1 ml-auto">
            <Flag className="h-3 w-3" /> reports
            <Trash2 className="h-3 w-3 ml-1" /> removals
            <Ban className="h-3 w-3 ml-1" /> bans
            <UserPlus className="h-3 w-3 ml-1" /> joins
          </span>
        </div>
      </main>
    </div>
  );
};

const SystemLogs = () => (
  <ModeratorGate>
    <SystemLogsContent />
  </ModeratorGate>
);

export default SystemLogs;
