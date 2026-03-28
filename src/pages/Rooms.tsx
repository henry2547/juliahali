import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Settings, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { SettingsDialog } from "@/components/SettingsDialog";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useActiveUsers } from "@/hooks/useActiveUsers";

interface Room {
  id: string;
  name: string;
  description: string;
  emoji: string;
}

interface RoomWithCount extends Room {
  messageCount: number;
}

const Rooms = () => {
  const [rooms, setRooms] = useState<RoomWithCount[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [showSettings, setShowSettings] = useState(false);
  const navigate = useNavigate();
  const { activeUsers } = useActiveUsers();

  useEffect(() => {
    checkAuth();
    loadRooms();
  }, [navigate]);

  const checkAuth = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) {
      navigate("/");
      return;
    }

    const { data: userData } = await supabase
      .from("users")
      .select("*")
      .eq("auth_uid", user.id)
      .single();

    if (!userData) {
      navigate("/");
      return;
    }

    setCurrentUser(userData);
  };

  const loadRooms = async () => {
    const { data, error } = await supabase
      .from("rooms")
      .select("*")
      .order("created_at");

    if (error) {
      console.error("Error loading rooms:", error);
      toast.error("Failed to load rooms");
      return;
    }

    if (!data) return;

    // Load message counts for each room
    const roomsWithCounts = await Promise.all(
      data.map(async (room) => {
        const { count } = await supabase
          .from("messages")
          .select("*", { count: "exact", head: true })
          .eq("room_id", room.id);

        return {
          ...room,
          messageCount: count || 0,
        };
      })
    );

    setRooms(roomsWithCounts);
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="container mx-auto px-4 py-4 flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-primary">Julia Hali</h1>
            {currentUser && (
              <p className="text-sm text-muted-foreground">Welcome, {currentUser.nickname}</p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button variant="ghost" size="icon" onClick={() => setShowSettings(true)}>
              <Settings className="h-5 w-5" />
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        <div className="mb-6">
          <h2 className="text-3xl font-bold mb-2">Choose a Room</h2>
          <p className="text-muted-foreground">Join a conversation that resonates with you</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {rooms.map((room) => (
            <Card
              key={room.id}
              className="cursor-pointer transition-all hover:scale-105 hover:shadow-lg relative"
              onClick={() => navigate(`/room/${room.id}`)}
            >
              {room.messageCount > 0 && (
                <div className="absolute top-3 right-3 bg-primary text-primary-foreground text-xs font-semibold px-2 py-1 rounded-full">
                  {room.messageCount}
                </div>
              )}
              <CardHeader>
                <div className="text-4xl mb-2">{room.emoji}</div>
                <CardTitle className="text-xl">{room.name}</CardTitle>
                <CardDescription>{room.description}</CardDescription>
                <div className="flex items-center gap-1.5 mt-2 text-xs text-muted-foreground">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
                  </span>
                  <Users className="h-3 w-3" />
                  <span>{activeUsers.length} online</span>
                </div>
              </CardHeader>
            </Card>
          ))}
        </div>
      </main>

      <SettingsDialog
        open={showSettings}
        onOpenChange={setShowSettings}
        currentUser={currentUser}
        onUserUpdate={setCurrentUser}
      />
    </div>
  );
};

export default Rooms;