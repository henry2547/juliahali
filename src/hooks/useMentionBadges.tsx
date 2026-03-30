import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

const SEEN_KEY = "julia-hali-seen-mentions";

const getSeenMentions = (): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY) || "{}");
  } catch {
    return {};
  }
};

const setSeenMention = (roomId: string, timestamp: string) => {
  const seen = getSeenMentions();
  seen[roomId] = timestamp;
  localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
};

export const useMentionBadges = (nickname: string | undefined) => {
  const [mentionRooms, setMentionRooms] = useState<Set<string>>(new Set());

  const checkMentions = useCallback(async () => {
    if (!nickname) return;

    const seen = getSeenMentions();

    const { data: messages } = await supabase
      .from("messages")
      .select("room_id, created_at")
      .contains("mentions", [nickname]);

    if (!messages) return;

    const rooms = new Set<string>();
    for (const msg of messages) {
      const lastSeen = seen[msg.room_id];
      if (!lastSeen || new Date(msg.created_at) > new Date(lastSeen)) {
        rooms.add(msg.room_id);
      }
    }
    setMentionRooms(rooms);
  }, [nickname]);

  useEffect(() => {
    checkMentions();
    const interval = setInterval(checkMentions, 15000);
    return () => clearInterval(interval);
  }, [checkMentions]);

  const markRoomSeen = useCallback((roomId: string) => {
    setSeenMention(roomId, new Date().toISOString());
    setMentionRooms((prev) => {
      const next = new Set(prev);
      next.delete(roomId);
      return next;
    });
  }, []);

  return { mentionRooms, markRoomSeen };
};
