import { useEffect, useState, useRef, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ArrowLeft, Send, Reply, X, Loader2, Pencil, Check, MessageCircle } from "lucide-react";
import { ChatSkeleton } from "@/components/ChatSkeleton";
import { HelpDialog } from "@/components/HelpDialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { MessageBubble } from "@/components/MessageBubble";
import { UserAvatar } from "@/components/UserAvatar";
import { UserProfileDialog } from "@/components/UserProfileDialog";
import { DateSeparator } from "@/components/DateSeparator";
import { CommunityGuidelines } from "@/components/CommunityGuidelines";
import { PinnedAnnouncement } from "@/components/PinnedAnnouncement";
import { MentionSuggest } from "@/components/MentionSuggest";
import { formatMessageDate, shouldShowDateSeparator } from "@/utils/dateUtils";
import { sanitizeMessage, containsProfanity } from "@/utils/profanityFilter";
import { getRoomTheme } from "@/utils/roomThemes";
import { RealtimeChannel } from "@supabase/supabase-js";
import { useRoomActiveUsers } from "@/hooks/useActiveUsers";
import { useWhisperContext } from "@/contexts/WhisperProvider";
import { ChatHeaderMenu } from "@/components/ChatHeaderMenu";
import { cn } from "@/lib/utils";
import { Search } from "lucide-react";
import { OnboardingTour } from "@/components/OnboardingTour";
import { ScrollToBottom } from "@/components/ScrollToBottom";
import { useBackgroundNotifier } from "@/hooks/useBackgroundNotifier";
import { useNotifications } from "@/hooks/useNotifications";
import { useNotificationPrefs } from "@/hooks/useNotificationPrefs";
import BannedScreen from "@/components/BannedScreen";
import { usePageMeta } from "@/hooks/usePageMeta";
import { mergeIncomingMessage, replaceOptimisticMessage } from "@/utils/messageMerge";
import { markRoomSeenAt } from "@/utils/roomSeen";
import { getGroupPosition } from "@/utils/messageGrouping";
import { RoomHeatBadge } from "@/components/RoomHeatBadge";
import { getHeatLevel } from "@/utils/roomThemes";
import { useAnnouncements } from "@/hooks/useAnnouncements";
import { useVisualViewport } from "@/hooks/useVisualViewport";
import { AnnouncementComposer } from "@/components/moderation/AnnouncementComposer";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Megaphone } from "lucide-react";

interface Message {
  id: string;
  text: string;
  nickname: string;
  user_id: string;
  created_at: string;
  reply_to: string | null;
  edited_at: string | null;
  is_deleted: boolean;
  report_count?: number;
}

interface Room {
  id: string;
  name: string;
  emoji: string;
  theme: string | null;
  pinned_message: string | null;
}

const ChatRoom = () => {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const [room, setRoom] = useState<Room | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [showMyProfile, setShowMyProfile] = useState(false);
  const [messageText, setMessageText] = useState(() => {
    if (typeof window === "undefined") return "";
    try {
      return localStorage.getItem(`julia-hali-draft-${roomId}`) || "";
    } catch {
      return "";
    }
  });
  const [isLoading, setIsLoading] = useState(false);
  const [messagesLoaded, setMessagesLoaded] = useState(false);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
  const sendingRef = useRef(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const isAtBottomRef = useRef(true);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const { activeUsers } = useRoomActiveUsers(roomId);
  const [showActiveUsers, setShowActiveUsers] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [isModerator, setIsModerator] = useState(false);
  const [showAnnouncer, setShowAnnouncer] = useState(false);
  const whisper = useWhisperContext();
  const { announcements } = useAnnouncements(roomId);
  const { height: viewportHeight, keyboardOpen } = useVisualViewport();
  const [guidelinesAccepted, setGuidelinesAccepted] = useState(() => {
    return localStorage.getItem("julia-hali-guidelines-accepted") === "true";
  });

  // Reload draft when switching rooms
  useEffect(() => {
    if (!roomId) return;
    setEditingMessage(null);
    setReplyTo(null);
    setSelectedUserId(null);
    try {
      setMessageText(localStorage.getItem(`julia-hali-draft-${roomId}`) || "");
    } catch {
      setMessageText("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);

  // Debounced persistence of the draft per room
  useEffect(() => {
    if (!roomId) return;
    const key = `julia-hali-draft-${roomId}`;
    const t = setTimeout(() => {
      try {
        if (messageText) localStorage.setItem(key, messageText);
        else localStorage.removeItem(key);
      } catch {
        /* ignore quota errors */
      }
    }, 250);
    return () => clearTimeout(t);
  }, [messageText, roomId]);

  const roomTheme = useMemo(() => getRoomTheme(room?.theme), [room?.theme]);

  usePageMeta(
    room ? `${room.name} · Julia` : "Julia · Chat",
    room
      ? `Join the ${room.name} room on Julia — anonymous, supportive conversation that disappears after 3 days.`
      : "Anonymous, supportive chat rooms on Julia."
  );

  // Debounce "others online" so rapid join/leave churn doesn't flicker
  // the seen indicators. Increases apply immediately; decreases wait 5s.
  const rawOtherCount = Math.max(0, activeUsers.length - 1);
  const [stableOtherCount, setStableOtherCount] = useState(rawOtherCount);
  const dropTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (rawOtherCount >= stableOtherCount) {
      // Someone joined (or no change) — apply right away, cancel pending drop.
      if (dropTimerRef.current) {
        clearTimeout(dropTimerRef.current);
        dropTimerRef.current = null;
      }
      if (rawOtherCount !== stableOtherCount) setStableOtherCount(rawOtherCount);
      return;
    }
    // Count dropped — wait before lowering to absorb brief disconnects.
    if (dropTimerRef.current) clearTimeout(dropTimerRef.current);
    dropTimerRef.current = setTimeout(() => {
      setStableOtherCount(rawOtherCount);
      dropTimerRef.current = null;
    }, 5000);

    return () => {
      if (dropTimerRef.current) {
        clearTimeout(dropTimerRef.current);
        dropTimerRef.current = null;
      }
    };
  }, [rawOtherCount, stableOtherCount]);

  const mentionSuggestions = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.toLowerCase();
    return activeUsers
      .map((u) => u.nickname)
      .filter((n) => n.toLowerCase().includes(q) && n !== currentUser?.nickname)
      .slice(0, 5);
  }, [mentionQuery, activeUsers, currentUser?.nickname]);

  useEffect(() => {
    checkAuth();
    loadRoom();
    loadMessages();
    subscribeToMessages();

    if (roomId) {
      localStorage.setItem("julia-hali-last-room", roomId);
      // Opening the room clears its unread badge in the room list…
      markRoomSeenAt(roomId);
    }

    return () => {
      // …and leaving stamps the read time again so messages read while the
      // room was open never come back as unread.
      if (roomId) markRoomSeenAt(roomId);
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
      }
    };
  }, [roomId]);

  const { permission, requestPermission } = useNotifications();
  const { prefs: notifPrefs } = useNotificationPrefs();

  // Ask for notification permission only from a real tap. Chrome treats a
  // prompt raised without a user gesture as abusive and silences the site's
  // notifications behind a "possible spam" warning.
  const askForNotifications = () => {
    if (!notifPrefs.desktop || permission !== "default") return;
    if (localStorage.getItem("julia-hali-notif-asked") === "true") return;
    localStorage.setItem("julia-hali-notif-asked", "true");
    void requestPermission();
  };

  // Restore saved scroll position once messages load. We persist a *message index*
  // (not raw pixels) so layout shifts (image loads, font swaps, height changes)
  // don't drift the resume point.
  const didRestoreScrollRef = useRef(false);
  useEffect(() => {
    if (!messagesLoaded || !roomId || didRestoreScrollRef.current) return;
    if (messages.length === 0) { didRestoreScrollRef.current = true; return; }
    didRestoreScrollRef.current = true;

    const viewport = scrollAreaRef.current?.querySelector(
      "[data-radix-scroll-area-viewport]"
    ) as HTMLElement | null;
    if (!viewport) return;

    const savedRaw = localStorage.getItem(`julia-hali-scroll-idx-${roomId}`);
    const savedIdx = savedRaw ? parseInt(savedRaw, 10) : NaN;

    requestAnimationFrame(() => {
      if (!Number.isNaN(savedIdx) && savedIdx >= 0 && savedIdx < messages.length) {
        const target = viewport.querySelector<HTMLElement>(
          `[data-msg-index="${savedIdx}"]`
        );
        if (target) {
          // Position the saved message near the top of the viewport
          viewport.scrollTop = Math.max(0, target.offsetTop - 12);
        } else {
          viewport.scrollTop = viewport.scrollHeight;
        }
      } else {
        viewport.scrollTop = viewport.scrollHeight;
      }
      const distanceFromBottom = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight;
      isAtBottomRef.current = distanceFromBottom < 80;
      setShowScrollBtn(distanceFromBottom > 150);
    });
  }, [messagesLoaded, roomId, messages.length]);

  // Scroll anchoring: when new messages append while user is reading older ones,
  // preserve their visual position (don't push content up).
  const prevMessageCountRef = useRef(0);
  const preAppendMetricsRef = useRef<{ scrollHeight: number; scrollTop: number } | null>(null);
  useEffect(() => {
    const viewport = scrollAreaRef.current?.querySelector(
      "[data-radix-scroll-area-viewport]"
    ) as HTMLElement | null;
    if (!viewport) { prevMessageCountRef.current = messages.length; return; }

    const prevCount = prevMessageCountRef.current;
    const grew = messages.length > prevCount;

    if (grew && !isAtBottomRef.current && preAppendMetricsRef.current) {
      // After DOM updates, restore scrollTop so the visible message stays put.
      const { scrollHeight: prevH, scrollTop: prevT } = preAppendMetricsRef.current;
      requestAnimationFrame(() => {
        const delta = viewport.scrollHeight - prevH;
        if (delta > 0) viewport.scrollTop = prevT + delta;
      });
    }

    prevMessageCountRef.current = messages.length;
    preAppendMetricsRef.current = {
      scrollHeight: viewport.scrollHeight,
      scrollTop: viewport.scrollTop,
    };
  }, [messages]);

  useEffect(() => {
    const last = messages[messages.length - 1];
    const isIncoming = last && last.user_id !== currentUser?.id && !last.id.startsWith("temp-");

    const isWindowActive = !document.hidden && document.hasFocus();

    // The banner, chime and OS notifications are raised app-wide by
    // MessageNotifications for every room, this one included. Here we only
    // keep the room's scroll position and unread badge in sync.
    if (isAtBottomRef.current && isWindowActive) {
      scrollToBottom();
      setUnreadCount(0);
    } else if (isIncoming) {
      setUnreadCount((c) => c + 1);
    }
  }, [messages]);

  useBackgroundNotifier({
    unreadCount,
    titleFlashEnabled: notifPrefs.titleFlash,
  });

  // Scroll listener: tracks bottom state + persists *message index* (debounced + rAF).
  useEffect(() => {
    const viewport = scrollAreaRef.current?.querySelector("[data-radix-scroll-area-viewport]") as HTMLElement | null;
    if (!viewport) return;
    let saveTimer: ReturnType<typeof setTimeout> | null = null;
    let rafId: number | null = null;
    let pendingTop = viewport.scrollTop;

    const persistIndex = () => {
      if (!roomId || !didRestoreScrollRef.current) return;
      const atBottom = isAtBottomRef.current;
      if (atBottom) {
        localStorage.removeItem(`julia-hali-scroll-idx-${roomId}`);
        return;
      }
      // Find the topmost visible message bubble and save its index.
      const nodes = viewport.querySelectorAll<HTMLElement>("[data-msg-index]");
      const viewportTop = viewport.scrollTop;
      let topIdx = -1;
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (n.offsetTop + n.offsetHeight >= viewportTop) {
          topIdx = parseInt(n.dataset.msgIndex || "-1", 10);
          break;
        }
      }
      if (topIdx >= 0) {
        localStorage.setItem(`julia-hali-scroll-idx-${roomId}`, String(topIdx));
      }
    };

    const handleScroll = () => {
      pendingTop = viewport.scrollTop;
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        const { scrollHeight, clientHeight } = viewport;
        const distanceFromBottom = scrollHeight - pendingTop - clientHeight;
        const atBottom = distanceFromBottom < 80;
        isAtBottomRef.current = atBottom;
        setShowScrollBtn(distanceFromBottom > 150);
        if (atBottom) setUnreadCount(0);

        if (saveTimer) clearTimeout(saveTimer);
        saveTimer = setTimeout(persistIndex, 400);
      });
    };
    viewport.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      viewport.removeEventListener("scroll", handleScroll);
      if (saveTimer) clearTimeout(saveTimer);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [messagesLoaded, roomId]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (editingMessage) {
        setEditingMessage(null);
        setMessageText("");
      } else if (replyTo) {
        setReplyTo(null);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [replyTo, editingMessage]);

  const scrollToBottom = () => {
    scrollRef.current?.scrollIntoView({ behavior: "smooth" });
    setUnreadCount(0);
  };

  const checkAuth = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { navigate("/"); return; }

    const { data: userData } = await supabase
      .from("users")
      .select("*")
      .eq("auth_uid", user.id)
      .single();

    if (!userData) { navigate("/"); return; }
    setCurrentUser(userData);

    // Only verified moderators get the broadcast composer in the chat menu.
    const { data: roleRow } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .in("role", ["moderator", "admin"])
      .maybeSingle();
    setIsModerator(!!roleRow);

    // Live-watch this user's profile for bans (is_deleted flips to true)
    const banChannel = supabase
      .channel(`user-ban-${userData.id}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "users", filter: `id=eq.${userData.id}` },
        (payload) => {
          const next = payload.new as any;
          setCurrentUser((prev: any) => {
            const wasRestricted = !!prev?.is_deleted;
            const nowRestricted = !!next?.is_deleted;
            if (!wasRestricted && nowRestricted) {
              toast.error("Your account has been restricted by a moderator.");
            } else if (wasRestricted && !nowRestricted) {
              toast.success("A moderator has restored your access. Welcome back!");
            }
            return prev ? { ...prev, ...next } : prev;
          });
        }
      )
      .subscribe();

    // Real-time severance: listen for moderator force-exit broadcasts
    const forceExitChannel = supabase
      .channel("user-events")
      .on("broadcast", { event: "FORCE_EXIT" }, (msg) => {
        const p = (msg.payload as any) ?? {};
        if (p.targetUid && p.targetUid === userData.id) {
          setCurrentUser((prev: any) =>
            prev
              ? { ...prev, is_deleted: true, ban_reason: p.reason ?? null, ban_until: p.until ?? null }
              : prev
          );
        }
      })
      .subscribe();

    return () => {
      supabase.removeChannel(banChannel);
      supabase.removeChannel(forceExitChannel);
    };
  };

  const loadRoom = async () => {
    const { data, error } = await supabase
      .from("rooms")
      .select("*")
      .eq("id", roomId)
      .single();

    if (error) {
      console.error("Error loading room:", error);
      toast.error("Room not found");
      navigate("/rooms");
      return;
    }
    setRoom(data);
  };

  const loadMessages = async () => {
    const { data, error } = await supabase
      .from("messages")
      .select("*")
      .eq("room_id", roomId)
      .order("created_at", { ascending: true });

    if (error) { console.error("Error loading messages:", error); setMessagesLoaded(true); return; }
    setMessages(data || []);
    setMessagesLoaded(true);
  };

  const subscribeToMessages = () => {
    const channel = supabase
      .channel(`room-${roomId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `room_id=eq.${roomId}` },
        (payload) => {
          const newMessage = payload.new as Message;
          // Realtime can echo our own insert — never show a message twice.
          setMessages((prev) => mergeIncomingMessage(prev, newMessage));
        }
      )
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages", filter: `room_id=eq.${roomId}` },
        (payload) => {
          setMessages((prev) => prev.map((msg) => (msg.id === payload.new.id ? payload.new as Message : msg)));
        }
      )
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "messages", filter: `room_id=eq.${roomId}` },
        (payload) => {
          setMessages((prev) => prev.filter((msg) => msg.id !== payload.old.id));
        }
      )
      .subscribe();

    channelRef.current = channel;
  };

  const handleSendMessage = async () => {
    const raw = messageText.trim();
    if (!raw || !currentUser || sendingRef.current) return;

    // --- Editing an existing message ---
    if (editingMessage) {
      if (editingMessage.text === raw) {
        setEditingMessage(null);
        setMessageText("");
        return;
      }

      sendingRef.current = true;
      setIsLoading(true);
      try {
        const cleanText = sanitizeMessage(raw);
        if (containsProfanity(raw)) {
          toast.warning("Your message was filtered for inappropriate language.");
        }
        const { data: updated, error } = await supabase
          .from("messages")
          .update({ text: cleanText, edited_at: new Date().toISOString() })
          .eq("id", editingMessage.id)
          .select()
          .single();
        if (error) throw error;

        if (updated) {
          setMessages((prev) =>
            prev.map((msg) => (msg.id === updated.id ? (updated as Message) : msg))
          );
        }
        setEditingMessage(null);
        setMessageText("");
        toast.success("Message updated");
      } catch (error) {
        console.error("Error editing message:", error);
        toast.error("Failed to update message");
      } finally {
        sendingRef.current = false;
        setIsLoading(false);
      }
      return;
    }

    // --- Sending a new message (guarded so one message is never sent twice) ---
    sendingRef.current = true;
    setIsLoading(true);

    const cleanText = sanitizeMessage(raw);
    if (containsProfanity(raw)) {
      toast.warning("Your message was filtered for inappropriate language.");
    }

    const mentionMatches = cleanText.match(/@(\w+)/g);
    const mentions = mentionMatches ? mentionMatches.map((m) => m.slice(1)) : [];

    const optimisticMessage: Message = {
      id: `temp-${crypto.randomUUID()}`,
      user_id: currentUser.id,
      nickname: currentUser.nickname,
      text: cleanText,
      reply_to: replyTo?.id || null,
      created_at: new Date().toISOString(),
      edited_at: null,
      is_deleted: false,
    };

    setMessages((prev) => [...prev, optimisticMessage]);
    setMessageText("");
    setReplyTo(null);
    setMentionQuery(null);

    try {
      const { data: inserted, error } = await supabase
        .from("messages")
        .insert({
          room_id: roomId,
          user_id: currentUser.id,
          nickname: currentUser.nickname,
          text: cleanText,
          reply_to: optimisticMessage.reply_to,
          mentions: mentions.length > 0 ? mentions : [],
        })
        .select()
        .single();
      if (error) throw error;

      if (inserted) {
        setMessages((prev) =>
          replaceOptimisticMessage(prev, optimisticMessage.id, inserted as Message)
        );
      }
    } catch (error) {
      console.error("Error sending message:", error);
      toast.error("Failed to send message");
      setMessages((prev) => prev.filter((msg) => msg.id !== optimisticMessage.id));
    } finally {
      sendingRef.current = false;
      setIsLoading(false);
    }
  };

  const handleStartEdit = (message: Message) => {
    if (message.user_id !== currentUser?.id || message.is_deleted) return;
    setEditingMessage(message);
    setMessageText(message.text);
    setReplyTo(null);
    setMentionQuery(null);
  };

  const handleCancelEdit = () => {
    setEditingMessage(null);
    setMessageText("");
  };

  const handleJumpToMessage = (messageId: string) => {
    const viewport = scrollAreaRef.current?.querySelector(
      "[data-radix-scroll-area-viewport]"
    ) as HTMLElement | null;
    const target = viewport?.querySelector<HTMLElement>(
      `[data-message-id="${messageId}"]`
    );
    if (!target) return;
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedMessageId(messageId);
    window.setTimeout(() => {
      setHighlightedMessageId((current) => (current === messageId ? null : current));
    }, 1800);
  };

  const handleDeleteMessage = async (messageId: string) => {
    try {
      const { error } = await supabase.from("messages").delete().eq("id", messageId);
      if (error) throw error;
      toast.success("Message deleted");
    } catch (error) {
      console.error("Error deleting message:", error);
      toast.error("Failed to delete message");
    }
  };

  const getReplyToMessage = (replyToId: string | null) => {
    if (!replyToId) return null;
    return messages.find((m) => m.id === replyToId) || null;
  };

  const filteredMessages = searchQuery
    ? messages.filter((m) => m.text.toLowerCase().includes(searchQuery.toLowerCase()) || m.nickname.toLowerCase().includes(searchQuery.toLowerCase()))
    : messages;

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setMessageText(value);

    const cursorPos = e.target.selectionStart || value.length;
    const textBeforeCursor = value.slice(0, cursorPos);
    const atMatch = textBeforeCursor.match(/@(\w*)$/);
    if (atMatch) {
      setMentionQuery(atMatch[1]);
    } else {
      setMentionQuery(null);
    }
  };

  const handleMentionSelect = (nickname: string) => {
    const cursorPos = messageText.length;
    const textBeforeCursor = messageText.slice(0, cursorPos);
    const newText = textBeforeCursor.replace(/@(\w*)$/, `@${nickname} `) + messageText.slice(cursorPos);
    setMessageText(newText);
    setMentionQuery(null);
  };

  const handleAcceptGuidelines = () => {
    localStorage.setItem("julia-hali-guidelines-accepted", "true");
    setGuidelinesAccepted(true);
    askForNotifications();
  };

  const isInitialLoading = !room || !messagesLoaded;

  if (currentUser?.is_deleted) {
    return <BannedScreen reason={currentUser?.ban_reason} until={currentUser?.ban_until} />;
  }

  return (
    <div
      className="flex flex-col h-screen bg-chat-background"
      // Follow the visual viewport so the keyboard never hides the messages
      // or the composer behind it.
      style={viewportHeight ? { height: `${viewportHeight}px` } : undefined}
    >
      {isInitialLoading && (
        <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-4 bg-background/95 backdrop-blur-sm">
          <div className="relative">
            <div className="absolute inset-0 animate-ping rounded-full bg-primary/30" />
            <div className="relative rounded-full bg-primary/10 p-5">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          </div>
          <p className="text-sm text-muted-foreground animate-pulse">
            {!room ? "Opening room…" : "Loading messages…"}
          </p>
        </div>
      )}
      {!guidelinesAccepted && <CommunityGuidelines onAccept={handleAcceptGuidelines} />}
      <OnboardingTour enabled={guidelinesAccepted && messagesLoaded} />

      {/* Header */}
      <header data-tour="header" className={cn("border-b px-2 sm:px-4 py-2 sm:py-3 flex items-center justify-between shadow-sm sticky top-0 z-50 backdrop-blur-md bg-card/80", roomTheme.headerBg)}>
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 flex-shrink-0"
            onClick={() => navigate("/rooms")}
            aria-label="Back to rooms"
            title="Back to rooms"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xl sm:text-2xl flex-shrink-0">{room?.emoji}</span>
            <div className="min-w-0">
              <h1 className={cn("font-semibold text-sm sm:text-base truncate", roomTheme.accent)}>{room?.name}</h1>
              <p className="text-[10px] sm:text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-green-500"></span>
                  </span>
                  {activeUsers.length} online
                  <RoomHeatBadge
                    heat={getHeatLevel(
                      messages.filter(
                        (m) => Date.now() - new Date(m.created_at).getTime() < 60 * 60 * 1000,
                      ).length,
                    )}
                    className="ml-1"
                  />
                </span>
              </p>
            </div>
          </div>
        </div>
        {currentUser?.nickname && (
          <UserAvatar
            nickname={currentUser.nickname}
            size="sm"
            online
            onClick={() => setShowMyProfile(true)}
            className="mr-1"
          />
        )}
        <ChatHeaderMenu
          onShowHelp={() => setShowHelp(true)}
          onToggleSearch={() => setShowSearch(!showSearch)}
          onToggleUsers={() => setShowActiveUsers(!showActiveUsers)}
          showSearch={showSearch}
          showActiveUsers={showActiveUsers}
          onOpenAnnouncement={isModerator ? () => setShowAnnouncer(true) : undefined}
          whisperProps={{
            pendingRequests: whisper.pendingRequests,
            outgoingPending: whisper.outgoingPending,
            acceptedChats: whisper.acceptedChats,
            currentUserId: currentUser?.id || "",
            onAccept: whisper.acceptRequest,
            onReject: whisper.rejectRequest,
            onOpenChat: whisper.openChat,
          }}
        />
      </header>

      {/* Pinned Announcement */}
      {room?.pinned_message && (
        <PinnedAnnouncement message={room.pinned_message} className={roomTheme.accentMuted} />
      )}

      {/* Moderator broadcasts (this room + all rooms) — pinned above the messages */}
      {announcements.map((announcement) => (
        <PinnedAnnouncement
          key={announcement.id}
          message={announcement.body}
          title={announcement.title}
          announcementId={announcement.id}
        />
      ))}

      {/* Search Bar */}
      {showSearch && (
        <div className="border-b bg-card px-3 sm:px-4 py-2 flex items-center gap-2">
          <Search className="h-4 w-4 text-muted-foreground flex-shrink-0" />
          <Input
            placeholder="Search messages..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-8 text-sm"
            autoFocus
          />
          <Button variant="ghost" size="icon" className="h-8 w-8 flex-shrink-0" onClick={() => { setShowSearch(false); setSearchQuery(""); }}>
            <X className="h-4 w-4" />
          </Button>
        </div>
      )}

      {/* Active Users Panel */}
      {showActiveUsers && (
        <div className="border-b bg-muted/30 px-3 sm:px-4 py-3">
          <div className="max-w-4xl mx-auto">
            <p className="text-xs font-semibold text-muted-foreground mb-2">Online ({activeUsers.length})</p>
            <div className="flex flex-wrap gap-2">
              {activeUsers.map((user) => (
                <button
                  key={user.user_id}
                  type="button"
                  onClick={() => setSelectedUserId(user.user_id)}
                  className="inline-flex items-center gap-1 rounded-full border bg-card px-2 py-1 text-xs transition-colors hover:border-primary/40 hover:bg-primary/5"
                  title={`View ${user.nickname}'s profile`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-green-500" />
                  {user.nickname}
                </button>
              ))}
              {activeUsers.length === 0 && <span className="text-xs text-muted-foreground">No active users</span>}
            </div>
          </div>
        </div>
      )}

      {/* Messages */}
      <div className="chat-wallpaper flex-1 relative overflow-hidden">
        <ScrollArea className="h-full px-2 sm:px-4" ref={scrollAreaRef} hideScrollbar>
          {!messagesLoaded ? (
            <ChatSkeleton />
          ) : (
            <div className="py-4 max-w-4xl mx-auto space-y-1">
              {filteredMessages.map((message, index) => {
                const prevMessage = index > 0 ? filteredMessages[index - 1] : null;
                const showDateSeparator = shouldShowDateSeparator(
                  new Date(message.created_at),
                  prevMessage ? new Date(prevMessage.created_at) : null
                );

                return (
                  <div
                    key={message.id}
                    data-msg-index={index}
                    data-message-id={message.id}
                    className={cn(
                      "transition-shadow",
                      highlightedMessageId === message.id && "reply-flash"
                    )}
                  >
                    {showDateSeparator && <DateSeparator date={formatMessageDate(new Date(message.created_at))} />}
                    <MessageBubble
                      message={message}
                      isOwn={message.user_id === currentUser?.id}
                      onReply={() => {
                        setEditingMessage(null);
                        setReplyTo(message);
                      }}
                      onDelete={handleDeleteMessage}
                      onEdit={handleStartEdit}
                      onJumpToReply={handleJumpToMessage}
                      currentUserId={currentUser?.id || ""}
                      replyToMessage={getReplyToMessage(message.reply_to)}
                      onWhisperRequest={whisper.sendRequest}
                      otherActiveCount={stableOtherCount}
                      roomId={roomId}
                      roomName={room?.name}
                      groupPosition={getGroupPosition(
                        filteredMessages,
                        index,
                        (m) => m.user_id,
                        (m) => m.created_at,
                      )}
                    />
                  </div>
                );
              })}
              {filteredMessages.length === 0 && (
                <div className="flex flex-col items-center gap-2 py-16 text-center text-muted-foreground">
                  <MessageCircle className="h-9 w-9 opacity-40" />
                  <p className="text-sm font-medium">
                    {searchQuery ? "No messages match your search" : "No messages yet"}
                  </p>
                  {!searchQuery && (
                    <p className="text-xs opacity-80">Be the first to say hello 👋</p>
                  )}
                </div>
              )}
              <div ref={scrollRef} />
            </div>
          )}
        </ScrollArea>
        <ScrollToBottom visible={showScrollBtn} onClick={scrollToBottom} unreadCount={unreadCount} />
      </div>

      {/* Edit Preview */}
      {editingMessage && (
        <div className="mx-auto w-full max-w-4xl border-t bg-muted/40 p-2 sm:p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1 text-sm">
              <p className="flex items-center gap-2 font-medium text-primary">
                <Pencil className="h-4 w-4 flex-shrink-0" />
                Editing message
              </p>
              <p className="truncate text-xs text-muted-foreground">{editingMessage.text}</p>
            </div>
            <Button variant="ghost" size="sm" onClick={handleCancelEdit}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {/* Reply Preview */}
      {replyTo && (
        <div className="border-t bg-muted/30 p-2 sm:p-3 max-w-4xl mx-auto w-full">
          <div className="flex justify-between items-start">
            <div className="text-sm min-w-0 flex-1">
              <p className="font-medium text-primary flex items-center gap-2">
                <Reply className="h-4 w-4 flex-shrink-0" />
                <span className="truncate">Replying to {replyTo.nickname}</span>
              </p>
              <p className="text-xs truncate text-muted-foreground">{replyTo.text}</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setReplyTo(null)}>Cancel</Button>
          </div>
        </div>
      )}

      {/* Input */}
      <div
        className={cn(
          "relative border-t bg-card/80 p-2 backdrop-blur-xl sm:p-4 sm:pb-[4.5rem] dark:border-white/10 dark:bg-[#0B0F17]/80",
          // Reserve room for the floating dock only while it is visible.
          keyboardOpen ? "pb-2" : "pb-[4.5rem]",
        )}
      >
        {currentUser?.is_deleted ? (
          <div className="max-w-4xl mx-auto rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-center">
            <p className="text-sm font-medium text-destructive">Access restricted</p>
            <p className="text-xs text-muted-foreground mt-1">
              You can no longer send messages. A moderator has restricted this account.
            </p>
          </div>
        ) : (
          <>
            <MentionSuggest
              suggestions={mentionSuggestions}
              onSelect={handleMentionSelect}
              visible={mentionQuery !== null}
            />
            <div data-tour="input" className="mx-auto flex max-w-4xl items-center gap-2">
              <Input
                placeholder={
                  editingMessage
                    ? "Edit your message…"
                    : "Type a message... (use @ to mention)"
                }
                value={messageText}
                onChange={handleInputChange}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && mentionQuery === null) {
                    handleSendMessage();
                  }
                }}
                maxLength={2000}
                enterKeyHint="send"
                // A chat composer holds free text: keep the browser's
                // password / card / address autofill strip out of the way.
                type="text"
                name="message"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                className="h-11 flex-1 rounded-full border-border/60 bg-background/60 text-base backdrop-blur sm:text-sm dark:border-white/10 dark:bg-white/[0.06]"
              />
              <Button
                size="icon"
                onClick={handleSendMessage}
                disabled={isLoading || !messageText.trim()}
                className="h-11 w-11 flex-shrink-0 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-[0_6px_18px_-6px_rgba(16,185,129,0.8)] transition-transform active:scale-95 disabled:opacity-40 disabled:shadow-none"
                title={editingMessage ? "Save changes" : "Send message"}
              >
                {editingMessage ? <Check className="h-4 w-4" /> : <Send className="h-4 w-4" />}
              </Button>
            </div>
          </>
        )}
      </div>
      <HelpDialog open={showHelp} onOpenChange={setShowHelp} />

      {/* Moderator broadcast composer (verified moderators only) */}
      <Dialog open={showAnnouncer} onOpenChange={setShowAnnouncer}>
        <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto border-border/60 bg-card/95 backdrop-blur-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Megaphone className="h-5 w-5 text-amber-500" />
              Broadcast notice
            </DialogTitle>
          </DialogHeader>
          <AnnouncementComposer defaultRoomId={roomId} onSent={() => setShowAnnouncer(false)} />
        </DialogContent>
      </Dialog>

      {/* My profile */}
      <UserProfileDialog
        open={showMyProfile}
        onOpenChange={setShowMyProfile}
        userId={currentUser?.id ?? null}
        currentUserId={currentUser?.id}
        onNicknameUpdated={(u) => setCurrentUser(u)}
      />

      {/* Another participant's profile */}
      <UserProfileDialog
        open={!!selectedUserId}
        onOpenChange={(open) => {
          if (!open) setSelectedUserId(null);
        }}
        userId={selectedUserId}
        currentUserId={currentUser?.id}
        onWhisper={whisper.sendRequest}
      />
    </div>
  );
};

export default ChatRoom;
