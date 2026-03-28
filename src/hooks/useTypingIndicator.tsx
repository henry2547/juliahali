import { useEffect, useState, useRef, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

interface TypingUser {
  nickname: string;
  user_id: string;
}

export const useTypingIndicator = (roomId: string | undefined, currentUserId: string | undefined, currentNickname: string | undefined) => {
  const [typingUsers, setTypingUsers] = useState<TypingUser[]>([]);
  const typingTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);

  useEffect(() => {
    if (!roomId) return;

    const loadTyping = async () => {
      const { data } = await supabase
        .from("typing_indicators")
        .select("user_id, nickname")
        .eq("room_id", roomId);
      if (data) {
        setTypingUsers(data.filter((u) => u.user_id !== currentUserId));
      }
    };

    loadTyping();

    const channel = supabase
      .channel(`typing-${roomId}`)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "typing_indicators",
        filter: `room_id=eq.${roomId}`,
      }, () => {
        loadTyping();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
      // Clean up own typing indicator
      if (currentUserId && roomId) {
        supabase.from("typing_indicators").delete().eq("user_id", currentUserId).eq("room_id", roomId).then();
      }
    };
  }, [roomId, currentUserId]);

  const setTyping = useCallback(async () => {
    if (!roomId || !currentUserId || !currentNickname) return;

    if (!isTypingRef.current) {
      isTypingRef.current = true;
      await supabase.from("typing_indicators").upsert({
        room_id: roomId,
        user_id: currentUserId,
        nickname: currentNickname,
      }, { onConflict: "user_id,room_id" }).then();
    }

    if (typingTimeout.current) clearTimeout(typingTimeout.current);
    typingTimeout.current = setTimeout(async () => {
      isTypingRef.current = false;
      await supabase.from("typing_indicators").delete().eq("user_id", currentUserId).eq("room_id", roomId);
    }, 3000);
  }, [roomId, currentUserId, currentNickname]);

  const clearTyping = useCallback(async () => {
    if (!roomId || !currentUserId) return;
    isTypingRef.current = false;
    if (typingTimeout.current) clearTimeout(typingTimeout.current);
    await supabase.from("typing_indicators").delete().eq("user_id", currentUserId).eq("room_id", roomId);
  }, [roomId, currentUserId]);

  return { typingUsers, setTyping, clearTyping };
};
