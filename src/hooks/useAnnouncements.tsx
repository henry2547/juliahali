import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface Announcement {
  id: string;
  title: string;
  body: string;
  target_room_id: string | null;
  created_at: string;
  expires_at: string | null;
}

const isLive = (announcement: Announcement) =>
  !announcement.expires_at || new Date(announcement.expires_at) > new Date();

/**
 * Live moderator announcements for one room, including global broadcasts.
 * Without a roomId it returns the global (all-rooms) broadcasts only, so the
 * room-selection page shows the same notice members see inside a room.
 * Realtime keeps every member in sync without a refresh.
 */
export const useAnnouncements = (roomId?: string) => {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);

  useEffect(() => {
    let active = true;

    const load = async () => {
      const now = new Date().toISOString();
      const scope = roomId
        ? `target_room_id.is.null,target_room_id.eq.${roomId}`
        : "target_room_id.is.null";
      const { data, error } = await supabase
        .from("announcements")
        .select("id, title, body, target_room_id, created_at, expires_at")
        .or(scope)
        .or(`expires_at.is.null,expires_at.gt.${now}`)
        .order("created_at", { ascending: false })
        .limit(5);

      if (!active) return;
      if (error) {
        // Announcements table not applied yet — stay quiet rather than break chat.
        setAnnouncements([]);
        return;
      }
      setAnnouncements(((data ?? []) as Announcement[]).filter(isLive));
    };

    void load();

    const channel = supabase
      .channel(`announcements-${roomId ?? "all"}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "announcements" },
        () => void load()
      )
      .subscribe();

    const timer = window.setInterval(() => void load(), 60_000);

    return () => {
      active = false;
      window.clearInterval(timer);
      supabase.removeChannel(channel);
    };
  }, [roomId]);

  return { announcements };
};
