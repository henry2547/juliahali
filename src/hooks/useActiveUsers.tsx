import { useEffect, useState, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface ActiveUser {
  nickname: string;
  user_id: string;
  last_active: string | null;
}

export const useActiveUsers = () => {
  const [activeUsers, setActiveUsers] = useState<Record<string, ActiveUser[]>>({});
  // Several components can watch active users at once (dock, hub, rooms);
  // each mount needs its own topic or Supabase rejects the second subscription.
  const channelNameRef = useRef(
    `active-users-${Math.random().toString(36).slice(2, 10)}`
  );

  useEffect(() => {
    loadActiveUsers();
    
    const channel = supabase
      .channel(channelNameRef.current)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "users" },
        () => loadActiveUsers()
      )
      .subscribe();

    // Refresh every 30s
    const interval = setInterval(loadActiveUsers, 30000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(interval);
    };
  }, []);

  const loadActiveUsers = async () => {
    // Get users active in the last 5 minutes
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    
    const { data } = await supabase
      .from("users")
      .select("id, nickname, last_active")
      .gte("last_active", fiveMinutesAgo);

    if (data) {
      // For now, active users are global (not per-room), so store under "global"
      setActiveUsers({ global: data.map(u => ({ nickname: u.nickname, user_id: u.id, last_active: u.last_active })) });
    }
  };

  return { activeUsers: activeUsers.global || [] };
};

export const useRoomActiveUsers = (roomId: string | undefined) => {
  const [activeUsers, setActiveUsers] = useState<ActiveUser[]>([]);

  useEffect(() => {
    if (!roomId) return;

    loadActiveUsers();

    const channel = supabase
      .channel(`room-active-${roomId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "typing_indicators", filter: `room_id=eq.${roomId}` },
        () => loadActiveUsers()
      )
      .subscribe();

    const interval = setInterval(loadActiveUsers, 15000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(interval);
    };
  }, [roomId]);

  const loadActiveUsers = async () => {
    if (!roomId) return;
    
    // Get distinct users who sent messages in this room recently (last 5 min activity)
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    
    const { data } = await supabase
      .from("users")
      .select("id, nickname, last_active")
      .gte("last_active", fiveMinutesAgo);

    setActiveUsers(data?.map(u => ({ nickname: u.nickname, user_id: u.id, last_active: u.last_active })) || []);
  };

  return { activeUsers };
};
