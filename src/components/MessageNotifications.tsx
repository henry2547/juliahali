import { useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { readPrefs } from "@/hooks/useNotificationPrefs";
import { playChime, vibrateNotification } from "@/utils/notificationSound";
import { showDesktopNotification } from "@/utils/desktopNotifications";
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
/** One OS notification per room per window, so bursts never flood Chrome. */
const SYSTEM_BATCH_MS = 4000;
/** Never raise system notifications faster than this, across all rooms. */
const SYSTEM_MIN_GAP_MS = 8000;

/**
 * True when the user is not looking at the app — the tab is hidden or another
 * window has focus. That is when a message must reach the OS notification
 * banner and stay in the tray.
 */
const isAppInBackground = () => document.hidden || !document.hasFocus();

interface SystemBatch {
  roomId: string;
  roomName: string;
  roomEmoji: string;
  nickname: string;
  text: string;
  count: number;
  timer: number;
}

/**
 * App-wide "new message" banner and chime. Listens to every room's inserts and
 * skips only the current user's own messages, so a message shows up in every
 * room — the one on screen included. The banner shows the sender, room and
 * message body for three seconds, and clicking it opens the room it came from.
 */
export const MessageNotifications = () => {
  const [notification, setNotification] = useState<MessageNotification | null>(null);
  const currentUserIdRef = useRef<string | null>(null);
  const roomsRef = useRef<Map<string, RoomInfo>>(new Map());
  const seenIdsRef = useRef<Set<string>>(new Set());
  const hideTimerRef = useRef<number | null>(null);
  const batchesRef = useRef<Map<string, SystemBatch>>(new Map());
  const lastSystemSentRef = useRef(0);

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

    const batches = batchesRef.current;

    const flushSystemNotification = (roomId: string) => {
      const batch = batches.get(roomId);
      if (!batch) return;

      // The user is back in the app — the in-app banner already covered this
      // batch, so don't pop a system notification on top of it.
      if (!isAppInBackground()) {
        batches.delete(roomId);
        return;
      }

      // Chrome starts muting sites that fire notifications in bursts, so keep a
      // minimum gap between system notifications and fold the rest into the batch.
      const wait = SYSTEM_MIN_GAP_MS - (Date.now() - lastSystemSentRef.current);
      if (wait > 0) {
        batch.timer = window.setTimeout(() => flushSystemNotification(roomId), wait);
        return;
      }
      lastSystemSentRef.current = Date.now();
      batches.delete(roomId);

      const extra = batch.count > 1 ? ` (+${batch.count - 1} more)` : "";
      void showDesktopNotification({
        title: `${batch.roomEmoji} ${batch.roomName}${extra}`,
        body: `${batch.nickname}: ${batch.text.slice(0, 120)}`,
        roomId,
        tag: `room-${roomId}`,
        timestamp: Date.now(),
      });
    };

    const queueSystemNotification = (message: IncomingMessage, room: RoomInfo) => {
      const existing = batches.get(message.room_id);
      if (existing) {
        existing.count += 1;
        existing.nickname = message.nickname;
        existing.text = message.text;
        return;
      }
      const timer = window.setTimeout(() => flushSystemNotification(message.room_id), SYSTEM_BATCH_MS);
      batches.set(message.room_id, {
        roomId: message.room_id,
        roomName: room.name,
        roomEmoji: room.emoji,
        nickname: message.nickname,
        text: message.text,
        count: 1,
        timer,
      });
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
          if (seenIdsRef.current.has(message.id)) return;

          seenIdsRef.current.add(message.id);
          if (seenIdsRef.current.size > MAX_REMEMBERED_IDS) {
            const oldest = seenIdsRef.current.values().next().value;
            if (oldest) seenIdsRef.current.delete(oldest);
          }

          void (async () => {
            const room = await getRoom(message.room_id);
            if (!active || !room) return;
            if (readPrefs().sound) {
              playChime();
              vibrateNotification();
            }
            setNotification({
              messageId: message.id,
              roomId: message.room_id,
              roomName: room.name,
              roomEmoji: room.emoji,
              nickname: message.nickname,
              text: message.text,
            });

            // System notification, so it still reaches the user while they are
            // in another app. Messages arriving in a burst are folded into one
            // notification per room instead of one per message.
            if (readPrefs().desktop && isAppInBackground()) {
              queueSystemNotification(message, room);
            }
          })();
        }
      )
      .subscribe();

    return () => {
      active = false;
      batches.forEach((batch) => window.clearTimeout(batch.timer));
      batches.clear();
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
