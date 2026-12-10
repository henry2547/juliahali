import { useState, useEffect, useRef, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { RealtimeChannel } from "@supabase/supabase-js";
import {
  appendWhisperMessage,
  receiveWhisperMessage,
  type WhisperMessage,
} from "@/utils/whisperMessages";

interface DmRequest {
  id: string;
  sender_id: string;
  receiver_id: string;
  sender_nickname: string;
  receiver_nickname: string;
  status: string;
  created_at: string;
}

/**
 * Whisper = ephemeral private chat.
 *
 * Messages are broadcast over a channel whose name includes the DM request's
 * unguessable UUID, so only the two participants (who can read that request
 * through RLS) know where to listen. Nothing is written to the database, so
 * closing the tab or the chat wipes the conversation.
 */
export const useWhisper = (currentUserId: string | undefined, currentNickname: string | undefined) => {
  const [pendingRequests, setPendingRequests] = useState<DmRequest[]>([]);
  const [activeChat, setActiveChat] = useState<DmRequest | null>(null);
  const [whisperMessages, setWhisperMessages] = useState<WhisperMessage[]>([]);
  const channelRef = useRef<RealtimeChannel | null>(null);

  // Load DM requests involving this user
  const loadRequests = useCallback(async () => {
    if (!currentUserId) return;
    const { data } = await supabase
      .from("dm_requests")
      .select("*")
      .or(`sender_id.eq.${currentUserId},receiver_id.eq.${currentUserId}`)
      .order("created_at", { ascending: false });
    if (data) setPendingRequests(data as DmRequest[]);
  }, [currentUserId]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  // Subscribe to DM request changes
  useEffect(() => {
    if (!currentUserId) return;
    const channel = supabase
      .channel("dm-requests-updates")
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "dm_requests",
      }, (payload: any) => {
        loadRequests();

        const row = payload.new;
        if (!row) return;

        // Someone wants to whisper you
        if (payload.eventType === "INSERT" && row.receiver_id === currentUserId) {
          toast(`${row.sender_nickname} wants to whisper with you`, {
            description: "Open Whispers to accept or decline",
            position: "top-center",
          });
          if (typeof Notification !== "undefined" && Notification.permission === "granted") {
            new Notification("New whisper request", {
              body: `${row.sender_nickname} wants to whisper with you`,
              icon: "/icons/icon-192.png",
            });
          }
        }

        // Your request was accepted
        if (
          payload.eventType === "UPDATE" &&
          row.sender_id === currentUserId &&
          row.status === "accepted"
        ) {
          toast.success(`${row.receiver_nickname} accepted your whisper`, {
            position: "top-center",
          });
        }
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [currentUserId, loadRequests]);

  // Send a whisper request
  const sendRequest = async (receiverId: string, receiverNickname: string) => {
    if (!currentUserId || !currentNickname) return;
    if (receiverId === currentUserId) return;
    try {
      const { error } = await supabase.from("dm_requests").insert({
        sender_id: currentUserId,
        receiver_id: receiverId,
        sender_nickname: currentNickname,
        receiver_nickname: receiverNickname,
      });
      if (error) {
        if (error.code === "23505") {
          toast.info("You already sent a whisper request to this user");
        } else throw error;
      } else {
        toast.success(`Whisper request sent to ${receiverNickname}`);
      }
    } catch (e) {
      console.error("Error sending whisper request:", e);
      toast.error("Failed to send whisper request");
    }
  };

  // Accept a request
  const acceptRequest = async (requestId: string) => {
    try {
      const { error } = await supabase
        .from("dm_requests")
        .update({ status: "accepted" })
        .eq("id", requestId);
      if (error) throw error;
      toast.success("Whisper request accepted");
      loadRequests();
    } catch (e) {
      console.error(e);
      toast.error("Failed to accept request");
    }
  };

  // Reject / cancel a request
  const rejectRequest = async (requestId: string) => {
    try {
      const { error } = await supabase
        .from("dm_requests")
        .delete()
        .eq("id", requestId);
      if (error) throw error;
      loadRequests();
    } catch (e) {
      console.error(e);
      toast.error("Failed to reject request");
    }
  };

  const teardownChannel = useCallback(() => {
    if (channelRef.current) {
      supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    }
  }, []);

  // Open an ephemeral chat via Realtime Broadcast
  const openChat = (request: DmRequest) => {
    teardownChannel();
    setActiveChat(request);
    setWhisperMessages([]);

    // The request UUID is only readable by the two participants (RLS), which
    // keeps the channel name unguessable for everyone else.
    const participants = [request.sender_id, request.receiver_id];
    const channelName = `whisper-${request.id}`;

    const channel = supabase
      .channel(channelName, { config: { broadcast: { self: false } } })
      .on("broadcast", { event: "whisper-msg" }, (payload) => {
        const msg = payload.payload as WhisperMessage | undefined;
        // Drops our own echo, third parties and duplicates in one place.
        setWhisperMessages((prev) =>
          receiveWhisperMessage(prev, msg, currentUserId ?? "", participants)
        );
      })
      .subscribe();

    channelRef.current = channel;
  };

  // Send a whisper message (broadcast only, no persistence)
  const sendWhisperMessage = async (text: string) => {
    const clean = text.trim().slice(0, 2000);
    if (!channelRef.current || !currentUserId || !currentNickname || !clean) return;

    const msg: WhisperMessage = {
      id: crypto.randomUUID(),
      text: clean,
      nickname: currentNickname,
      senderId: currentUserId,
      timestamp: new Date().toISOString(),
    };

    setWhisperMessages((prev) => appendWhisperMessage(prev, msg));

    await channelRef.current.send({
      type: "broadcast",
      event: "whisper-msg",
      payload: msg,
    });
  };

  // Close the chat (auto-destruct)
  const closeChat = () => {
    teardownChannel();
    setActiveChat(null);
    setWhisperMessages([]);
  };

  // Closing the tab also drops the channel and the in-memory conversation.
  useEffect(() => {
    const handlePageHide = () => {
      teardownChannel();
      setActiveChat(null);
      setWhisperMessages([]);
    };
    window.addEventListener("pagehide", handlePageHide);
    return () => {
      window.removeEventListener("pagehide", handlePageHide);
      teardownChannel();
    };
  }, [teardownChannel]);

  const incomingPending = pendingRequests.filter(
    (r) => r.receiver_id === currentUserId && r.status === "pending"
  );
  const outgoingPending = pendingRequests.filter(
    (r) => r.sender_id === currentUserId && r.status === "pending"
  );
  const acceptedChats = pendingRequests.filter((r) => r.status === "accepted");

  return {
    pendingRequests: incomingPending,
    outgoingPending,
    acceptedChats,
    allRequests: pendingRequests,
    sendRequest,
    acceptRequest,
    rejectRequest,
    openChat,
    closeChat,
    activeChat,
    whisperMessages,
    sendWhisperMessage,
  };
};
