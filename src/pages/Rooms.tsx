import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Users } from "lucide-react";
import { HelpDialog } from "@/components/HelpDialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { SettingsDialog } from "@/components/SettingsDialog";
import { HeaderMenu } from "@/components/HeaderMenu";
import { useActiveUsers } from "@/hooks/useActiveUsers";
import { RoomHeatBadge } from "@/components/RoomHeatBadge";
import { getRoomTheme, getHeatLevel, HeatLevel } from "@/utils/roomThemes";
import { useMentionBadges } from "@/hooks/useMentionBadges";
import { cn } from "@/lib/utils";
import { DailyAffirmation } from "@/components/DailyAffirmation";
import { SavedAffirmationsDialog } from "@/components/SavedAffirmationsDialog";
import { AboutDialog } from "@/components/AboutDialog";
import { BookmarksDialog } from "@/components/BookmarksDialog";
import { DeleteAccountDialog } from "@/components/DeleteAccountDialog";
import { syncBookmarksFromServer } from "@/utils/bookmarks";
import { ThemeToggle } from "@/components/ThemeToggle";
import { usePageMeta } from "@/hooks/usePageMeta";

interface Room {
  id: string;
  name: string;
  description: string;
  emoji: string;
  theme: string | null;
  pinned_message: string | null;
}

interface RoomWithStats extends Room {
  messageCount: number;
  recentCount: number;
  heat: HeatLevel;
}

const Rooms = () => {
  const [rooms, setRooms] = useState<RoomWithStats[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showSaved, setShowSaved] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [showBookmarks, setShowBookmarks] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const navigate = useNavigate();
  const { activeUsers } = useActiveUsers();
  const { mentionRooms, markRoomSeen } = useMentionBadges(currentUser?.nickname);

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
      <header className="border-b bg-card/80 backdrop-blur-md sticky top-0 z-50">
        <div className="container mx-auto px-4 py-3 flex justify-between items-center">
          <div className="flex min-w-0 items-center gap-2">
            <img
              src="/julia-logo.jpg"
              alt="Julia logo"
              className="h-9 w-9 flex-shrink-0 rounded-xl object-cover shadow-sm ring-1 ring-border"
            />
            <div className="min-w-0">
              <h1 className="truncate text-xl font-bold text-primary sm:text-2xl">Julia</h1>
              {currentUser && (
                <p className="truncate text-xs text-muted-foreground sm:text-sm">Welcome, {currentUser.nickname}</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1">
            <ThemeToggle className="h-8 w-8" />
            <HeaderMenu
              onShowHelp={() => setShowHelp(true)}
              onShowSettings={() => setShowSettings(true)}
              showSettings
              onShowSavedAffirmations={() => setShowSaved(true)}
              onShowAbout={() => setShowAbout(true)}
              onShowBookmarks={() => setShowBookmarks(true)}
              onShowDeleteAccount={() => setShowDelete(true)}
            />
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 sm:py-8">
        <div className="mb-4 sm:mb-6">
          <h2 className="text-2xl sm:text-3xl font-bold mb-1 sm:mb-2">Choose a Room</h2>
          <p className="text-sm sm:text-base text-muted-foreground">Join a conversation that resonates with you</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
          {rooms.map((room) => {
            const theme = getRoomTheme(room.theme);
            return (
              <Card
                key={room.id}
                className={cn("cursor-pointer transition-all hover:scale-[1.02] sm:hover:scale-105 hover:shadow-lg relative", theme.accentMuted)}
                onClick={() => { markRoomSeen(room.id); navigate(`/room/${room.id}`); }}
              >
                {room.messageCount > 0 && (
                  <div className={cn("absolute top-3 right-3 text-xs font-semibold px-2 py-1 rounded-full", theme.badge, theme.badgeText)}>
                    {room.messageCount}
                  </div>
                )}
                <CardHeader className="relative p-4 sm:p-6">
                  {mentionRooms.has(room.id) && (
                    <span
                      className="absolute top-3 left-3 inline-flex items-center justify-center h-5 w-5 rounded-full bg-primary text-primary-foreground text-[11px] font-bold shadow-md ring-2 ring-background animate-in zoom-in-50 duration-300"
                      aria-label="You were mentioned in this room"
                      title="You were mentioned"
                    >
                      @
                    </span>
                  )}
                  <div className="text-3xl sm:text-4xl mb-2">{room.emoji}</div>
                  <CardTitle className={cn("text-lg sm:text-xl", theme.accent)}>{room.name}</CardTitle>
                  <CardDescription className="text-xs sm:text-sm">{room.description}</CardDescription>
                  <div className="flex items-center justify-between mt-2">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
                      </span>
                      <Users className="h-3 w-3" />
                      <span>{activeUsers.length} online</span>
                    </div>
                    <RoomHeatBadge heat={room.heat} />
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
      <DailyAffirmation />
    </div>
  );
};

export default Rooms;
