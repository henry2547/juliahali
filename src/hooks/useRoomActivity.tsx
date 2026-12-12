import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getRoomsBaseline, markRoomSeenAt, readRoomSeenMap } from "@/utils/roomSeen";
import {
  ActivityMessage,
  RoomActivity,
  buildRoomActivity,
  roomActivityFor,
} from "@/utils/roomActivity";

export type { RoomActivity } from "@/utils/roomActivity";
export { roomActivityFor } from "@/utils/roomActivity";

/**
 * How many recent messages are inspected to find each room's latest message
 * and count unread ones. Messages expire after three days, so this covers the
 * whole live history of a normal workspace.
 */
const MESSAGE_WINDOW = 500;

/**
 * Live per-room activity for the room list: the latest message in every room
 * and how many unread messages it holds. Subscribes to every room's inserts so
 * a room can jump to the top and flag itself the moment a message arrives.
 */
export const useRoomActivity = (roomIds: string[], currentUserId?: string) => {
  const [activity, setActivity] = useState<Record<string, RoomActivity>>({});

  const roomIdsRef = useRef(roomIds);
  const userIdRef = useRef(currentUserId);
  roomIdsRef.current = roomIds;
  userIdRef.current = currentUserId;
  const roomKey = roomIds.join(",");

  const load = useCallback(async () => {
    const ids = roomIdsRef.current;
    if (ids.length === 0) return;

    const { data, error } = await supabase
      .from("messages")
      .select("id, room_id, user_id, nickname, text, created_at")
      .eq("is_deleted", false)
      .order("created_at", { ascending: false })
      .limit(MESSAGE_WINDOW);

    if (error) {
      console.error("Error loading room activity:", error);
      return;
    }

    setActivity(
      buildRoomActivity(
        ids,
        (data || []) as ActivityMessage[],
        readRoomSeenMap(),
        getRoomsBaseline(),
        userIdRef.current,
      ),
    );
  }, []);

  useEffect(() => {
    if (!currentUserId) return;
    void load();
  }, [currentUserId, roomKey, load]);

  useEffect(() => {
    const channel = supabase
      .channel("rooms-activity")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages" },
        (payload) => {
          const message = payload.new as ActivityMessage & { is_deleted?: boolean };
          if (message.is_deleted) return;
          setActivity((prev) => {
            const entry = prev[message.room_id];
            if (!entry) return prev;
            const isMine = message.user_id === userIdRef.current;
            return {
              ...prev,
              [message.room_id]: {
                latest: {
                  id: message.id,
                  user_id: message.user_id,
                  nickname: message.nickname,
                  text: message.text,
                  created_at: message.created_at,
                },
                unread: isMine ? entry.unread : entry.unread + 1,
              },
            };
          });
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "messages" },
        (payload) => {
          const message = payload.new as ActivityMessage & { is_deleted?: boolean };
          if (message.is_deleted) {
            void load();
            return;
          }
          setActivity((prev) => {
            const entry = prev[message.room_id];
            if (!entry?.latest || entry.latest.id !== message.id) return prev;
            return {
              ...prev,
              [message.room_id]: {
                ...entry,
                latest: { ...entry.latest, nickname: message.nickname, text: message.text },
              },
            };
          });
        },
      )
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "messages" }, () => {
        void load();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [load]);

  const markRoomSeen = useCallback((roomId: string) => {
    markRoomSeenAt(roomId);
    setActivity((prev) =>
      prev[roomId] ? { ...prev, [roomId]: { ...prev[roomId], unread: 0 } } : prev,
    );
  }, []);

  return { activity, markRoomSeen };
};
