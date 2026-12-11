import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useWhisper } from "@/hooks/useWhisper";
import { WhisperChat } from "@/components/WhisperChat";

type WhisperSession = ReturnType<typeof useWhisper> & {
  /** Chat profile id (users.id), empty until the anonymous session loads. */
  currentUserId: string;
  currentNickname: string;
};

const WhisperContext = createContext<WhisperSession | null>(null);

/**
 * One app-wide Whisper session.
 *
 * The dock badge, the direct-whisper hub and the chat room all read the same
 * Realtime subscription, so a request is never handled twice. The encrypted
 * chat overlay is rendered here, which lets a whisper opened from the dock or
 * from a notification stay open while the user moves between screens.
 */
export const WhisperProvider = ({ children }: { children: ReactNode }) => {
  const [identity, setIdentity] = useState<{ id: string; nickname: string } | null>(null);
  const whisper = useWhisper(identity?.id, identity?.nickname);

  useEffect(() => {
    let active = true;

    const load = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!active) return;
      if (!user) {
        setIdentity(null);
        return;
      }
      const { data } = await supabase
        .from("users")
        .select("id, nickname")
        .eq("auth_uid", user.id)
        .maybeSingle();
      if (active) setIdentity(data ? { id: data.id, nickname: data.nickname } : null);
    };

    void load();
    const { data: listener } = supabase.auth.onAuthStateChange(() => {
      window.setTimeout(() => {
        if (active) void load();
      }, 0);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  // A desktop notification opens /rooms?whisper=<requestId> — resume that chat.
  useEffect(() => {
    if (!identity) return;
    const requestId = new URLSearchParams(window.location.search).get("whisper");
    if (!requestId) return;
    const match = whisper.allRequests.find((r) => r.id === requestId && r.status === "accepted");
    if (!match) return;

    whisper.openChat(match);
    const url = new URL(window.location.href);
    url.searchParams.delete("whisper");
    window.history.replaceState({}, "", `${url.pathname}${url.search}`);
    // openChat is stable enough for this one-shot deep link.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identity, whisper.allRequests]);

  const active = whisper.activeChat;
  const otherNickname = active
    ? active.sender_id === identity?.id
      ? active.receiver_nickname
      : active.sender_nickname
    : "";

  const value: WhisperSession = {
    ...whisper,
    currentUserId: identity?.id ?? "",
    currentNickname: identity?.nickname ?? "",
  };

  return (
    <WhisperContext.Provider value={value}>
      {children}
      {active && (
        <WhisperChat
          otherNickname={otherNickname}
          currentUserId={identity?.id ?? ""}
          messages={whisper.whisperMessages}
          onSend={whisper.sendWhisperMessage}
          onClose={whisper.closeChat}
          keyReady={whisper.keyReady}
          safetyNumber={whisper.safetyNumber}
        />
      )}
    </WhisperContext.Provider>
  );
};

export const useWhisperContext = (): WhisperSession => {
  const ctx = useContext(WhisperContext);
  if (!ctx) throw new Error("useWhisperContext must be used inside WhisperProvider");
  return ctx;
};
