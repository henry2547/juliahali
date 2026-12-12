import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { format, isToday } from "date-fns";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MessageCircle } from "lucide-react";
import { HelpDialog } from "@/components/HelpDialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { SettingsDialog } from "@/components/SettingsDialog";
import { SlideMenu } from "@/components/SlideMenu";
import { useActiveUsers } from "@/hooks/useActiveUsers";
import { getRoomTheme, getHeatLevel, heatConfig, HeatLevel } from "@/utils/roomThemes";
import { useMentionBadges } from "@/hooks/useMentionBadges";
import { roomActivityFor, useRoomActivity } from "@/hooks/useRoomActivity";
import { cn } from "@/lib/utils";
import { DailyAffirmation } from "@/components/DailyAffirmation";
import { SavedAffirmationsDialog } from "@/components/SavedAffirmationsDialog";
import { AboutDialog } from "@/components/AboutDialog";
import { BookmarksDialog } from "@/components/BookmarksDialog";
import { DeleteAccountDialog } from "@/components/DeleteAccountDialog";
import { FeedbackDialog } from "@/components/FeedbackDialog";
import { syncBookmarksFromServer } from "@/utils/bookmarks";
import { ThemeToggle } from "@/components/ThemeToggle";
import { usePageMeta } from "@/hooks/usePageMeta";
import { useAnnouncements } from "@/hooks/useAnnouncements";
import { PinnedAnnouncement } from "@/components/PinnedAnnouncement";

interface Room {
  id: string;
  name: string;
  description: string;
  emoji: string;
  theme: string | null;
  pinned_message: string | null;
  created_at: string;
}

interface RoomWithStats extends Room {
  messageCount: number;
  recentCount: number;
  heat: HeatLevel;
}

/** WhatsApp-style stamp: the time for today, otherwise the day. */
const formatPreviewTime = (iso: string) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return isToday(date) ? format(date, "HH:mm") : format(date, "d MMM");
};

const Rooms = () => {
  const [rooms, setRooms] = useState<RoomWithStats[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showSaved, setShowSaved] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [showBookmarks, setShowBookmarks] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const navigate = useNavigate();
  const { activeUsers } = useActiveUsers();
  const { mentionRooms, markRoomSeen: markMentionSeen } = useMentionBadges(currentUser?.nickname);
  // Latest message + unread count per room, kept live so a room jumps to the
  // top the moment a new message arrives.
  const { activity, markRoomSeen } = useRoomActivity(
    rooms.map((room) => room.id),
    currentUser?.id,
  );

  // Most recently active rooms first, so new messages are never buried.
  const sortedRooms = useMemo(() => {
    const lastActivity = (room: RoomWithStats) => {
      const latest = activity[room.id]?.latest;
      const stamp = latest ? new Date(latest.created_at).getTime() : new Date(room.created_at).getTime();
      return Number.isNaN(stamp) ? 0 : stamp;
    };
    return [...rooms].sort((a, b) => lastActivity(b) - lastActivity(a));
  }, [rooms, activity]);
  // All-rooms moderator broadcasts — same notice members see inside a room.
  const { announcements } = useAnnouncements();

  usePageMeta(
    "Rooms · Julia",
    "Choose a supportive room on Julia — anonymous chat for mental health, relationships, identity, healing, student life and positive vibes."
  );

  useEffect(() => {
    checkAuth();
    loadRooms();
  }, [navigate]);

  const checkAuth = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { navigate("/"); return; }

    const { data: userData } = await supabase
      .from("users")
      .select("*")
      .eq("auth_uid", user.id)
      .single();

    if (!userData) { navigate("/"); return; }
    setCurrentUser(userData);
    // Pull saved messages from any other device the user has reclaimed from.
    void syncBookmarksFromServer();
  };

  const loadRooms = async () => {
    const { data, error } = await supabase
      .from("rooms")
      .select("*")
      .order("created_at");

    if (error) { console.error("Error loading rooms:", error); toast.error("Failed to load rooms"); return; }
    if (!data) return;

    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();

    const roomsWithStats = await Promise.all(
      data.map(async (room) => {
        const [{ count: totalCount }, { count: recentCount }] = await Promise.all([
          supabase.from("messages").select("*", { count: "exact", head: true }).eq("room_id", room.id),
          supabase.from("messages").select("*", { count: "exact", head: true }).eq("room_id", room.id).gte("created_at", oneHourAgo),
        ]);

        const recent = recentCount || 0;
        return {
          ...room,
          messageCount: totalCount || 0,
          recentCount: recent,
          heat: getHeatLevel(recent),
        };
      })
    );

    setRooms(roomsWithStats);
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 border-b border-border/60 bg-background/70 backdrop-blur-xl dark:border-white/10 dark:bg-[#0B0F17]/70">
        <div className="container mx-auto flex items-center justify-between px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <img
              src="/julia-logo.jpg"
              alt="Julia logo"
              className="h-9 w-9 flex-shrink-0 rounded-xl object-cover shadow-sm ring-1 ring-border dark:ring-white/10"
            />
            <div className="min-w-0">
              <h1 className="truncate text-xl font-bold text-primary sm:text-2xl">Julia</h1>
              {currentUser && (
                <p className="truncate text-xs text-muted-foreground sm:text-sm">Welcome, {currentUser.nickname}</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <ThemeToggle className="h-8 w-8" />
            <SlideMenu
              onShowHelp={() => setShowHelp(true)}
              onShowSettings={() => setShowSettings(true)}
              onShowSavedAffirmations={() => setShowSaved(true)}
              onShowAbout={() => setShowAbout(true)}
              onShowBookmarks={() => setShowBookmarks(true)}
              onShowDeleteAccount={() => setShowDelete(true)}
              onShowFeedback={() => setShowFeedback(true)}
            />
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 pb-28 sm:py-8 sm:pb-28">
        <div className="mb-4 sm:mb-6">
          <h2 className="text-2xl sm:text-3xl font-bold mb-1 sm:mb-2">Choose a Room</h2>
          <p className="text-sm sm:text-base text-muted-foreground">Join a conversation that resonates with you</p>
        </div>

        {announcements.length > 0 && (
          <div className="mb-4 overflow-hidden rounded-2xl border border-amber-500/30 sm:mb-6">
            {announcements.map((announcement) => (
              <PinnedAnnouncement
                key={announcement.id}
                message={announcement.body}
                title={announcement.title}
                announcementId={announcement.id}
                className="last:border-b-0"
              />
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
          {sortedRooms.map((room) => {
            const theme = getRoomTheme(room.theme);
            const heat = heatConfig[room.heat];
            const { latest, unread } = roomActivityFor(activity, room.id);
            const hasUnread = unread > 0;
            return (
              <Card
                key={room.id}
                className={cn(
                  "group relative cursor-pointer overflow-hidden rounded-2xl border-border/60 bg-card/70 backdrop-blur-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-[0_18px_40px_-24px_rgba(16,185,129,0.55)]",
                  theme.accentMuted,
                  hasUnread && "border-primary/40 ring-1 ring-primary/25",
                )}
                onClick={() => {
                  markMentionSeen(room.id);
                  markRoomSeen(room.id);
                  navigate(`/room/${room.id}`);
                }}
              >
                {room.heat === "busy" && (
                  <span
                    aria-hidden
                    className="animate-heat-pulse pointer-events-none absolute inset-0 rounded-[inherit] bg-gradient-to-br from-emerald-500/25 via-teal-500/10 to-transparent"
                  />
                )}
                <CardHeader className="relative p-4 sm:p-5">
                  {mentionRooms.has(room.id) && (
                    <span
                      className="absolute left-3 top-3 inline-flex h-5 w-5 animate-in zoom-in-50 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground shadow-md ring-2 ring-background duration-300"
                      aria-label="You were mentioned in this room"
                      title="You were mentioned"
                    >
                      @
                    </span>
                  )}

                  <div className="absolute right-3 top-3 flex items-center gap-1.5">
                    {hasUnread ? (
                      <span
                        className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground shadow-sm"
                        title={`${unread} unread message${unread === 1 ? "" : "s"}`}
                        aria-label={`${unread} unread message${unread === 1 ? "" : "s"}`}
                      >
                        {unread > 99 ? "99+" : unread}
                      </span>
                    ) : (
                      room.messageCount > 0 && (
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold",
                            theme.badge,
                            theme.badgeText,
                          )}
                          title={`${room.messageCount} messages`}
                        >
                          <MessageCircle className="h-3 w-3" />
                          {room.messageCount}
                        </span>
                      )
                    )}
                  </div>

                  <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-2xl border border-border/60 bg-background/60 text-2xl shadow-sm dark:border-white/10 dark:bg-white/5">
                    {room.emoji}
                  </div>
                  <CardTitle className={cn("text-lg sm:text-xl", theme.accent)}>{room.name}</CardTitle>
                  <CardDescription className="line-clamp-2 text-xs sm:text-sm">
                    {room.description}
                  </CardDescription>

                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium",
                        room.heat === "busy"
                          ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-600 dark:text-emerald-300"
                          : "border-border/60 bg-background/50 text-muted-foreground dark:border-white/10 dark:bg-white/5",
                      )}
                    >
                      <span>{heat.emoji}</span>
                      {heat.label} now
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-background/50 px-2 py-0.5 text-[10px] text-muted-foreground dark:border-white/10 dark:bg-white/5">
                      <span className="relative flex h-1.5 w-1.5">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
                        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-green-500" />
                      </span>
                      {activeUsers.length} online
                    </span>
                  </div>

                  {/* Latest message preview — WhatsApp-style, so the room tells you what's new before you open it. */}
                  <div className="mt-3 border-t border-border/50 pt-2.5 dark:border-white/10">
                    {latest ? (
                      <div className="flex items-center gap-2">
                        <p
                          className={cn(
                            "min-w-0 flex-1 truncate text-xs sm:text-[13px]",
                            hasUnread ? "font-medium text-foreground" : "text-muted-foreground",
                          )}
                        >
                          <span className="font-semibold text-foreground/90">{latest.nickname}</span>
                          <span className="text-muted-foreground">: </span>
                          {latest.text}
                        </p>
                        <span className="shrink-0 text-[10px] font-medium text-muted-foreground">
                          {formatPreviewTime(latest.created_at)}
                        </span>
                      </div>
                    ) : (
                      <p className="truncate text-xs italic text-muted-foreground">
                        No messages yet — start the conversation
                      </p>
                    )}
                  </div>
                </CardHeader>
              </Card>
            );
          })}
        </div>
      </main>

      <SettingsDialog
        open={showSettings}
        onOpenChange={setShowSettings}
        currentUser={currentUser}
        onUserUpdate={setCurrentUser}
      />
      <HelpDialog open={showHelp} onOpenChange={setShowHelp} />
      <SavedAffirmationsDialog open={showSaved} onOpenChange={setShowSaved} />
      <AboutDialog open={showAbout} onOpenChange={setShowAbout} />
      <BookmarksDialog open={showBookmarks} onOpenChange={setShowBookmarks} />
      <DeleteAccountDialog open={showDelete} onOpenChange={setShowDelete} />
      <FeedbackDialog open={showFeedback} onOpenChange={setShowFeedback} />
      <DailyAffirmation />
    </div>
  );
};

export default Rooms;
