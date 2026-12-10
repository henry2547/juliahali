import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { readPrefs } from "@/hooks/useNotificationPrefs";
import { playChime } from "@/utils/notificationSound";
import {
  MessageNotificationBanner,
  type MessageNotification,
} from "@/components/MessageNotificationBanner";

interface RoomInfo {
  name: string;
  emoji: string;
}

interface IncomingMessage {
  id: string;
  room_id: string;
  user_id: string;
  nickname: string;
  text: string;
  is_deleted?: boolean | null;
}

const AUTO_HIDE_MS = 3000;
const MAX_REMEMBERED_IDS = 50;

/**
 * App-wide "new message" banner. Listens to every room's inserts, skips the
 * current user's own messages and the room already on screen (ChatRoom shows
 * its own in-room toast), then shows the sender, room and message body for
 * three seconds. Clicking the banner opens the room it came from.
 */
export const MessageNotifications = () => {
  const location = useLocation();
  const [notification, setNotification] = useState<MessageNotification | null>(null);
  const currentUserIdRef = useRef<string | null>(null);
  const currentRoomIdRef = useRef<string | null>(null);
  const roomsRef = useRef<Map<string, RoomInfo>>(new Map());
  const seenIdsRef = useRef<Set<string>>(new Set());
  const hideTimerRef = useRef<number | null>(null);

  // Remember which conversation is on screen so it isn't notified twice.
  useEffect(() => {
    const match = /^\/room\/([^/?#]+)/.exec(location.pathname);
    currentRoomIdRef.current = match ? match[1] : null;
  }, [location.pathname]);

  // Banner hides itself after three seconds, like a phone notification.
  useEffect(() => {
    if (!notification) return;
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => setNotification(null), AUTO_HIDE_MS);
    return () => {
      if (hideTimerRef.current) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
    };
  }, [notification]);

  useEffect(() => {
    let active = true;
    let channel: RealtimeChannel | null = null;

    const loadProfile = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!active) return;
      if (!user) {
        currentUserIdRef.current = null;
        return;
      }
      const { data: profile } = await supabase
        .from("users")
        .select("id")
        .eq("auth_uid", user.id)
        .maybeSingle();
      if (active) currentUserIdRef.current = profile?.id ?? null;
    };

    const loadRooms = async () => {
      const { data } = await supabase.from("rooms").select("id, name, emoji");
      if (!active || !data) return;
      const next = new Map<string, RoomInfo>();
      data.forEach((room) => {
        next.set(room.id, { name: room.name, emoji: room.emoji ?? "💬" });
      });
      roomsRef.current = next;
    };

    const getRoom = async (roomId: string): Promise<RoomInfo | null> => {
      const cached = roomsRef.current.get(roomId);
      if (cached) return cached;
      const { data } = await supabase
        .from("rooms")
        .select("name, emoji")
        .eq("id", roomId)
        .maybeSingle();
      if (!data) return null;
      const info: RoomInfo = { name: data.name, emoji: data.emoji ?? "💬" };
      roomsRef.current.set(roomId, info);
      return info;
    };

    void loadProfile();
    void loadRooms();

    // Deferred so Supabase's auth lock is released before we query again.
    const { data: authListener } = supabase.auth.onAuthStateChange(() => {
      window.setTimeout(() => {
        if (active) void loadProfile();
      }, 0);
    });

    channel = supabase
      .channel("message-notifications")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages" },
        (payload) => {
          const message = payload.new as IncomingMessage;
          if (!message?.id) return;
          const myUserId = currentUserIdRef.current;
          if (!myUserId || message.user_id === myUserId) return;
          if (message.is_deleted) return;
          if (currentRoomIdRef.current === message.room_id) return;
          if (seenIdsRef.current.has(message.id)) return;

          seenIdsRef.current.add(message.id);
          if (seenIdsRef.current.size > MAX_REMEMBERED_IDS) {
            const oldest = seenIdsRef.current.values().next().value;
            if (oldest) seenIdsRef.current.delete(oldest);
          }

          void (async () => {
            const room = await getRoom(message.room_id);
            if (!active || !room) return;
            if (readPrefs().sound) playChime();
            setNotification({
              messageId: message.id,
              roomId: message.room_id,
              roomName: room.name,
              roomEmoji: room.emoji,
              nickname: message.nickname,
              text: message.text,
            });
          })();
        }
      )
      .subscribe();

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
      if (channel) supabase.removeChannel(channel);
    };
  }, []);

  if (!notification) return null;

  return (
    <MessageNotificationBanner
      key={notification.messageId}
      notification={notification}
      onDismiss={() => setNotification(null)}
    />
  );
};
