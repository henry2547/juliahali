import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Ban,
  CircleDot,
  Flag,
  Home,
  Megaphone,
  MessageSquarePlus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Undo2,
  Users,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { ModeratorGate } from "@/components/moderation/ModeratorGate";
import { ModeratorHeader } from "@/components/moderation/ModeratorHeader";
import { BanUserDialog } from "@/components/moderation/BanUserDialog";
import { FeedbackQueue } from "@/components/moderation/FeedbackQueue";
import { AnnouncementComposer } from "@/components/moderation/AnnouncementComposer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usePageMeta } from "@/hooks/usePageMeta";
import { formatMessageTime } from "@/utils/dateUtils";
import { dismissReports, removeMessage, unbanUser } from "@/utils/moderationActions";
import { toast } from "sonner";

interface ReportedMessage {
  messageId: string;
  text: string;
  nickname: string;
  userId: string;
  roomName: string | null;
  isDeleted: boolean;
  reasons: string[];
  lastReportedAt: string;
}

interface ReportJoinRow {
  id: string;
  reason: string;
  created_at: string;
  messages: {
    id: string;
    text: string;
    nickname: string;
    user_id: string;
    is_deleted: boolean;
    rooms: { name: string } | null;
  } | null;
}

interface UserRow {
  id: string;
  nickname: string;
  is_deleted: boolean;
  last_active: string | null;
  created_at: string;
}

/** Two tabs per row on phones, all five across on wider screens. */
const tabClass =
  "flex-1 min-w-[calc(50%-0.25rem)] justify-center text-xs sm:min-w-0 sm:text-sm";

const ModerationPanelContent = () => {
  const [reported, setReported] = useState<ReportedMessage[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [reportSearch, setReportSearch] = useState("");
  const [banTarget, setBanTarget] = useState<{ id: string; nickname: string } | null>(null);
  const [newFeedback, setNewFeedback] = useState(0);

  usePageMeta("Moderation panel · Julia", "Review reports, remove content and enforce community rules.");

  const load = useCallback(async () => {
    setLoading(true);
    const [{ data: reports, error: reportError }, { data: userRows, error: userError }] =
      await Promise.all([
        supabase
          .from("message_reports")
          .select(
            "id, reason, created_at, messages!inner(id, text, nickname, user_id, is_deleted, rooms(name))"
          )
          .order("created_at", { ascending: false })
          .limit(300),
        supabase
          .from("users")
          .select("id, nickname, is_deleted, last_active, created_at")
          .order("last_active", { ascending: false, nullsFirst: false })
          .limit(300),
      ]);

    if (reportError) toast.error("Failed to load reports");
    if (userError) toast.error("Failed to load users");

    const grouped = new Map<string, ReportedMessage>();
    for (const r of (reports ?? []) as unknown as ReportJoinRow[]) {
      const msg = r.messages;
      if (!msg) continue;
      const existing = grouped.get(msg.id);
      if (existing) {
        if (!existing.reasons.includes(r.reason)) existing.reasons.push(r.reason);
        if (new Date(r.created_at) > new Date(existing.lastReportedAt)) {
          existing.lastReportedAt = r.created_at;
        }
      } else {
        grouped.set(msg.id, {
          messageId: msg.id,
          text: msg.text,
          nickname: msg.nickname,
          userId: msg.user_id,
          roomName: msg.rooms?.name ?? null,
          isDeleted: msg.is_deleted,
          reasons: [r.reason],
          lastReportedAt: r.created_at,
        });
      }
    }
    setReported(
      Array.from(grouped.values()).sort(
        (a, b) => new Date(b.lastReportedAt).getTime() - new Date(a.lastReportedAt).getTime()
      )
    );
    setUsers((userRows ?? []) as UserRow[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 20000);
    return () => clearInterval(timer);
  }, [load]);

  const handleDismiss = async (messageId: string) => {
    const res = await dismissReports(messageId);
    if (!res.ok) return toast.error(res.error ?? "Could not clear reports");
    toast.success("Reports cleared");
    setReported((prev) => prev.filter((m) => m.messageId !== messageId));
  };

  const handleRemove = async (messageId: string) => {
    const res = await removeMessage(messageId);
    if (!res.ok) return toast.error(res.error ?? "Could not remove message");
    toast.success("Message removed");
    setReported((prev) =>
      prev.map((m) => (m.messageId === messageId ? { ...m, isDeleted: true } : m))
    );
  };

  const handleUnban = async (userId: string, nickname: string) => {
    const res = await unbanUser(userId);
    if (!res.ok) return toast.error(res.error ?? "Could not restore user");
    toast.success(`${nickname} restored`);
    void load();
  };

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => u.nickname.toLowerCase().includes(q));
  }, [users, search]);

  const visibleReports = useMemo(() => {
    const q = reportSearch.trim().toLowerCase();
    if (!q) return reported;
    return reported.filter(
      (m) =>
        m.nickname.toLowerCase().includes(q) ||
        m.text.toLowerCase().includes(q) ||
        m.reasons.some((reason) => reason.toLowerCase().includes(q))
    );
  }, [reported, reportSearch]);

  const bannedCount = users.filter((u) => u.is_deleted).length;
  const openReports = reported.filter((m) => !m.isDeleted).length;

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/30">
      <ModeratorHeader
        title="Moderation panel"
        subtitle="Reports, bans and community rules"
        actions={
          <Button variant="ghost" size="icon" onClick={() => void load()} title="Refresh">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
        }
      />

      <main className="max-w-6xl mx-auto p-3 sm:p-4 space-y-3">
        <div className="grid grid-cols-3 gap-2">
          <Card>
            <CardContent className="p-3">
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                Open reports
              </p>
              <p className="text-xl font-bold text-destructive">{openReports}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3">
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                Banned users
              </p>
              <p className="text-xl font-bold">{bannedCount}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3">
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                Active users
              </p>
              <p className="text-xl font-bold">{users.length - bannedCount}</p>
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue="reports">
          <TabsList className="flex h-auto w-full max-w-2xl flex-wrap gap-1 rounded-xl p-1">
            <TabsTrigger value="reports" className={tabClass}>
              <Flag className="h-4 w-4 mr-1" />Reports
            </TabsTrigger>
            <TabsTrigger value="feedback" className={tabClass}>
              <MessageSquarePlus className="h-4 w-4 mr-1" />Feedback
              {newFeedback > 0 && (
                <span className="ml-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[9px] font-bold text-destructive-foreground">
                  {newFeedback}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="broadcast" className={tabClass}>
              <Megaphone className="h-4 w-4 mr-1" />Broadcast
            </TabsTrigger>
            <TabsTrigger value="users" className={tabClass}>
              <Users className="h-4 w-4 mr-1" />Users
            </TabsTrigger>
            <TabsTrigger value="rules" className={tabClass}>
              <ShieldCheck className="h-4 w-4 mr-1" />Rules
            </TabsTrigger>
          </TabsList>

          <TabsContent value="reports" className="space-y-2 mt-3">
            {reported.length > 0 && (
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search reports by nickname, text or reason…"
                  value={reportSearch}
                  onChange={(e) => setReportSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
            )}
            {reported.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center text-sm text-muted-foreground">
                  Nothing reported. Community is calm ✨
                </CardContent>
              </Card>
            ) : visibleReports.length === 0 ? (
              <Card>
                <CardContent className="py-8 text-center text-sm text-muted-foreground">
                  No reports match “{reportSearch}”.
                </CardContent>
              </Card>
            ) : (
              visibleReports.map((m) => (
                <Card
                  key={m.messageId}
                  className={`transition-all ${m.isDeleted ? "opacity-60" : "hover:shadow-md"}`}
                >
                  <CardContent className="p-3 space-y-2">
                    <div className="flex items-center gap-2 text-xs flex-wrap">
                      <span className="font-semibold">{m.nickname}</span>
                      {m.reasons.map((r) => (
                        <Badge key={r} variant="destructive" className="h-5 gap-1 px-1.5">
                          <Flag className="h-3 w-3" />
                          {r}
                        </Badge>
                      ))}
                      {m.roomName && (
                        <Badge variant="outline" className="h-5 gap-1 px-1.5">
                          <Home className="h-3 w-3" />
                          {m.roomName}
                        </Badge>
                      )}
                      {m.isDeleted && <Badge variant="outline">removed</Badge>}
                      <span className="text-muted-foreground ml-auto">
                        {formatMessageTime(new Date(m.lastReportedAt))}
                      </span>
                    </div>
                    <p className="text-sm break-words whitespace-pre-wrap">
                      {m.isDeleted ? (
                        <span className="italic opacity-70">message removed</span>
                      ) : (
                        m.text
                      )}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <Button size="sm" variant="outline" onClick={() => handleDismiss(m.messageId)}>
                        Dismiss
                      </Button>
                      {!m.isDeleted && (
                        <Button size="sm" variant="secondary" onClick={() => handleRemove(m.messageId)}>
                          <Trash2 className="h-3.5 w-3.5 mr-1" />Remove
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => setBanTarget({ id: m.userId, nickname: m.nickname })}
                      >
                        <Ban className="h-3.5 w-3.5 mr-1" />Ban
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </TabsContent>

          <TabsContent value="feedback" className="mt-3">
            <FeedbackQueue onCountChange={setNewFeedback} />
          </TabsContent>

          <TabsContent value="broadcast" className="mt-3">
            <AnnouncementComposer className="max-w-xl" />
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
                    <div
                      key={u.id}
                      className="flex items-center justify-between gap-2 p-3 hover:bg-muted/40"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-medium text-sm ${
                              u.is_deleted ? "text-destructive line-through" : ""
                            }`}
                          >
                            {u.nickname}
                          </span>
                          {isOnline && !u.is_deleted && (
                            <span className="flex items-center gap-1 text-[10px] text-emerald-600 dark:text-emerald-400">
                              <CircleDot className="h-2 w-2" /> online
                            </span>
                          )}
                          {u.is_deleted && (
                            <Badge variant="destructive" className="h-4 text-[10px]">
                              banned
                            </Badge>
                          )}
                        </div>
                        <p className="text-[11px] text-muted-foreground truncate">
                          joined {new Date(u.created_at).toLocaleDateString()} · last active{" "}
                          {u.last_active ? formatMessageTime(new Date(u.last_active)) : "—"}
                        </p>
                      </div>
                      {u.is_deleted ? (
                        <Button size="sm" variant="outline" onClick={() => handleUnban(u.id, u.nickname)}>
                          <Undo2 className="h-3.5 w-3.5 mr-1" />Unban
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive hover:text-destructive"
                          onClick={() => setBanTarget({ id: u.id, nickname: u.nickname })}
                        >
                          <Ban className="h-3.5 w-3.5 mr-1" />Ban
                        </Button>
                      )}
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="rules" className="mt-3">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-primary" /> Enforcement guide
                </CardTitle>
                <CardDescription className="text-xs">
                  Match the report reason to the usual action. Every action is logged.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-0 space-y-2 text-xs">
                {[
                  ["harassment", "Targeted insults or bullying", "Remove the message, ban 24h–7d"],
                  ["hate", "Slurs or attacks on a group", "Remove, permanent ban"],
                  ["spam", "Repeated flooding or links", "Remove, ban 1–24h"],
                  ["nsfw", "Sexual or graphic content", "Remove, permanent ban"],
                  ["impersonation", "Pretending to be someone else", "Ban permanently"],
                  ["other", "Anything else that breaks the guidelines", "Judge case by case"],
                ].map(([code, description, action]) => (
                  <div key={code} className="rounded-lg border p-2">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="h-5 px-1.5 font-mono text-[10px]">
                        {code}
                      </Badge>
                      <span className="font-medium">{description}</span>
                    </div>
                    <p className="text-muted-foreground mt-1">{action}</p>
                  </div>
                ))}
                <p className="text-muted-foreground pt-1">
                  Bans release the nickname and sever the user's live sessions instantly.
                </p>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>

      <BanUserDialog
        open={!!banTarget}
        onOpenChange={(open) => !open && setBanTarget(null)}
        userId={banTarget?.id ?? null}
        nickname={banTarget?.nickname}
        onBanned={() => void load()}
      />
    </div>
  );
};

const ModerationPanel = () => (
  <ModeratorGate>
    <ModerationPanelContent />
  </ModeratorGate>
);

export default ModerationPanel;
