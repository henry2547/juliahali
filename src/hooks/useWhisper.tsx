import { useState, useEffect, useRef, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { RealtimeChannel } from "@supabase/supabase-js";
import {
  appendWhisperMessage,
  receiveWhisperMessage,
  type EncryptedWhisperEnvelope,
  type WhisperMessage,
} from "@/utils/whisperMessages";
import { WhisperCipher } from "@/utils/whisperCipher";
import { registerSession, type SafetyNumber } from "@/utils/e2ee";
import { playChime } from "@/utils/notificationSound";
import { readPrefs } from "@/hooks/useNotificationPrefs";
import { showDesktopNotification } from "@/utils/desktopNotifications";

interface DmRequest {
  id: string;
  sender_id: string;
  receiver_id: string;
  sender_nickname: string;
  receiver_nickname: string;
  status: string;
  created_at: string;
}

export type WhisperSessionState = "connecting" | "ready";

/**
 * Whisper = ephemeral, end-to-end encrypted private chat.
 *
 * Each session generates an ephemeral ECDH keypair in the browser. Both peers
 * broadcast only their public key on a channel whose name includes the DM
 * request's unguessable UUID (readable by the two participants through RLS).
 * Every message is AES-GCM-256 encrypted with a fresh IV before it is
 * broadcast, and nothing is ever written to the database. Closing the chat,
 * closing the tab, or pressing Quick Exit destroys the session keys.
 */
export const useWhisper = (currentUserId: string | undefined, currentNickname: string | undefined) => {
  const [pendingRequests, setPendingRequests] = useState<DmRequest[]>([]);
  const [activeChat, setActiveChat] = useState<DmRequest | null>(null);
  const [whisperMessages, setWhisperMessages] = useState<WhisperMessage[]>([]);
  const [sessionState, setSessionState] = useState<WhisperSessionState>("connecting");
  const [safetyNumber, setSafetyNumber] = useState<SafetyNumber | null>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const cipherRef = useRef<WhisperCipher | null>(null);
  const unregisterRef = useRef<(() => void) | null>(null);
  const pendingEnvelopesRef = useRef<EncryptedWhisperEnvelope[]>([]);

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

        // Someone wants to whisper you — alert with one-tap actions.
        if (payload.eventType === "INSERT" && row.receiver_id === currentUserId) {
          const request = row as DmRequest;
          toast(`Whisper from @${row.sender_nickname}`, {
            description: "Tap to open private conversation",
            position: "top-center",
            duration: 10000,
            action: {
              label: "Accept & chat",
              onClick: () => {
                void acceptRequest(request.id);
              },
            },
            cancel: {
              label: "Decline",
              onClick: () => {
                void rejectRequest(request.id);
              },
            },
          });

          if (readPrefs().sound) playChime();

          // Only reach for the OS banner when the user is not looking at the
          // app; in the foreground the toast above is enough.
          if (readPrefs().desktop && (document.hidden || !document.hasFocus())) {
            void showDesktopNotification({
              title: `Whisper from @${row.sender_nickname}`,
              body: "Tap to open private conversation",
              tag: `whisper-${row.id}`,
              url: `/rooms?whisper=${row.id}`,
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

  // Accept a request and jump straight into the encrypted chat
  const acceptRequest = async (requestId: string) => {
    const request = pendingRequests.find((r) => r.id === requestId);
    try {
      const { error } = await supabase
        .from("dm_requests")
        .update({ status: "accepted" })
        .eq("id", requestId);
      if (error) throw error;
      toast.success("Whisper request accepted");
      loadRequests();
      if (request) openChat({ ...request, status: "accepted" });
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
    cipherRef.current?.destroy();
    cipherRef.current = null;
    unregisterRef.current?.();
    unregisterRef.current = null;
    pendingEnvelopesRef.current = [];
  }, []);

  // Open an ephemeral, end-to-end encrypted chat over Realtime Broadcast.
  const openChat = (request: DmRequest) => {
    teardownChannel();
    setActiveChat(request);
    setWhisperMessages([]);
    setSafetyNumber(null);
    setSessionState("connecting");
    pendingEnvelopesRef.current = [];

    if (!currentUserId) return;

    const participants = [request.sender_id, request.receiver_id];
    const cipher = new WhisperCipher(request.id);
    cipherRef.current = cipher;
    unregisterRef.current = registerSession(request.id, () => cipher.destroy());

    void (async () => {
      let publicKey: string | null = null;
      try {
        publicKey = await cipher.init();
      } catch (error) {
        console.error("Could not start encrypted whisper session:", error);
        toast.error("This browser cannot open an encrypted Whisper session");
        return;
      }
      if (!publicKey || cipherRef.current !== cipher) return;

      const channel = supabase.channel(`whisper-${request.id}`, {
        config: { broadcast: { self: false } },
      });

      const sendPublicKey = async () => {
        if (cipherRef.current !== cipher) return;
        await channel.send({
          type: "broadcast",
          event: "whisper-key",
          payload: { senderId: currentUserId, publicKey },
        });
      };

      const decryptAndAppend = async (envelope: EncryptedWhisperEnvelope) => {
        const plaintext = await cipher.decrypt(envelope);
        if (!plaintext) return false;
        setWhisperMessages((prev) =>
          receiveWhisperMessage(
            prev,
            {
              id: envelope.id,
              text: plaintext.text,
              replyTo: plaintext.replyTo ?? null,
              nickname: envelope.nickname,
              senderId: envelope.senderId,
              timestamp: envelope.timestamp,
            },
            currentUserId,
            participants
          )
        );
        return true;
      };

      const flushPending = async () => {
        if (!cipher.ready) return;
        const queued = pendingEnvelopesRef.current;
        pendingEnvelopesRef.current = [];
        for (const envelope of queued) {
          const ok = await decryptAndAppend(envelope);
          if (!ok) pendingEnvelopesRef.current.push(envelope);
        }
      };

      channel
        .on("broadcast", { event: "whisper-key" }, (event) => {
          const data = event.payload as { senderId?: string; publicKey?: string } | undefined;
          if (!data?.senderId || !data.publicKey) return;
          if (data.senderId === currentUserId || !participants.includes(data.senderId)) return;
          if (cipherRef.current !== cipher) return;

          void (async () => {
            let changed = false;
            try {
              changed = await cipher.acceptPeerKey(data.publicKey);
            } catch (error) {
              console.error("Ignoring invalid whisper public key:", error);
              return;
            }
            if (cipherRef.current !== cipher) return;
            setSafetyNumber(await cipher.safetyNumber());
            setSessionState("ready");
            // A late joiner needs our public key again to derive the same secret.
            if (changed) await sendPublicKey();
            await flushPending();
          })();
        })
        .on("broadcast", { event: "whisper-msg" }, (event) => {
          const envelope = event.payload as EncryptedWhisperEnvelope | undefined;
          if (!envelope?.id || !envelope.senderId) return;
          if (envelope.senderId === currentUserId) return;
          if (!participants.includes(envelope.senderId)) return;
          if (cipherRef.current !== cipher) return;

          void (async () => {
            if (!cipher.ready) {
              pendingEnvelopesRef.current.push(envelope);
              return;
            }
            const ok = await decryptAndAppend(envelope);
            if (!ok) pendingEnvelopesRef.current.push(envelope);
          })();
        })
        .subscribe((status) => {
          if (status === "SUBSCRIBED") void sendPublicKey();
        });

      channelRef.current = channel;
    })();
  };

  // Encrypt, then broadcast. Plaintext never leaves this function.
  const sendWhisperMessage = async (text: string, replyTo?: string | null) => {
    const clean = text.trim().slice(0, 2000);
    const cipher = cipherRef.current;
    if (!channelRef.current || !cipher || !currentUserId || !currentNickname || !clean) return;

    if (!cipher.ready) {
      toast.error("Secure channel is still establishing — try again in a moment");
      return;
    }

    const encrypted = await cipher.encrypt({ text: clean, replyTo: replyTo ?? null });
    if (!encrypted) {
      toast.error("Could not encrypt this message");
      return;
    }

    const message: WhisperMessage = {
      id: crypto.randomUUID(),
      text: clean,
      replyTo: replyTo ?? null,
      nickname: currentNickname,
      senderId: currentUserId,
      timestamp: new Date().toISOString(),
    };

    setWhisperMessages((prev) => appendWhisperMessage(prev, message));

    await channelRef.current.send({
      type: "broadcast",
      event: "whisper-msg",
      payload: {
        id: message.id,
        senderId: message.senderId,
        nickname: message.nickname,
        timestamp: message.timestamp,
        iv: encrypted.iv,
        ciphertext: encrypted.ciphertext,
      } satisfies EncryptedWhisperEnvelope,
    });
  };

  // Close the chat — destroys the session keys and the in-memory conversation.
  const closeChat = () => {
    teardownChannel();
    setActiveChat(null);
    setWhisperMessages([]);
    setSafetyNumber(null);
    setSessionState("connecting");
  };

  // Closing the tab also wipes the keys and the conversation.
  useEffect(() => {
    const handlePageHide = () => {
      teardownChannel();
      setActiveChat(null);
      setWhisperMessages([]);
      setSafetyNumber(null);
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
    sessionState,
    keyReady: sessionState === "ready",
    safetyNumber,
  };
};
