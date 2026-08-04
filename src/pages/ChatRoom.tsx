import { useEffect, useState, useRef, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ArrowLeft, Send, Reply, X, Loader2 } from "lucide-react";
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
import { useWhisper } from "@/hooks/useWhisper";
import { WhisperChat } from "@/components/WhisperChat";
import { ChatHeaderMenu } from "@/components/ChatHeaderMenu";
import { cn } from "@/lib/utils";
import { Search } from "lucide-react";
import { OnboardingTour } from "@/components/OnboardingTour";
import { ScrollToBottom } from "@/components/ScrollToBottom";
import { useBackgroundNotifier } from "@/hooks/useBackgroundNotifier";
import { useNotifications } from "@/hooks/useNotifications";
import { useNotificationPrefs } from "@/hooks/useNotificationPrefs";
import BannedScreen from "@/components/BannedScreen";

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
  const [searchQuery, setSearchQuery] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [bgMsgTrigger, setBgMsgTrigger] = useState(0);
  const isAtBottomRef = useRef(true);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const notifThrottleRef = useRef<{
    timer: ReturnType<typeof setTimeout> | null;
    pending: Message | null;
    countSinceLast: number;
    lastSentAt: number;
  }>({ timer: null, pending: null, countSinceLast: 0, lastSentAt: 0 });
  const { activeUsers } = useRoomActiveUsers(roomId);
  const [showActiveUsers, setShowActiveUsers] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const whisper = useWhisper(currentUser?.id, currentUser?.nickname);
  const [guidelinesAccepted, setGuidelinesAccepted] = useState(() => {
    return localStorage.getItem("julia-hali-guidelines-accepted") === "true";
  });

  // Reload draft when switching rooms
  useEffect(() => {
    if (!roomId) return;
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
    }

    return () => {
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
      }
      if (notifThrottleRef.current.timer) {
        clearTimeout(notifThrottleRef.current.timer);
        notifThrottleRef.current.timer = null;
      }
    };
  }, [roomId]);

  const { permission, requestPermission, sendNotification } = useNotifications();
  const { prefs: notifPrefs } = useNotificationPrefs();

  // Ask for notification permission once after the user accepts guidelines
  useEffect(() => {
    if (!guidelinesAccepted || !notifPrefs.desktop) return;
    if (permission === "default" && localStorage.getItem("julia-hali-notif-asked") !== "true") {
      localStorage.setItem("julia-hali-notif-asked", "true");
      requestPermission();
    }
  }, [guidelinesAccepted, permission, requestPermission, notifPrefs.desktop]);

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

    if (isAtBottomRef.current && isWindowActive) {
      scrollToBottom();
      setUnreadCount(0);
    } else if (isIncoming) {
      setUnreadCount((c) => c + 1);

      // Foreground in-app toast (top of screen) so notifications "pop" like WhatsApp
      // even when the tab is focused but user is scrolled up.
      if (isWindowActive) {
        const myNick = currentUser?.nickname;
        const isMention = myNick && new RegExp(`@${myNick}\\b`, "i").test(last.text);
        toast(
          `${last.nickname}: ${last.text.slice(0, 80)}${last.text.length > 80 ? "…" : ""}`,
          {
            description: isMention ? "mentioned you" : `${room?.emoji ?? "💬"} ${room?.name ?? ""}`,
            duration: isMention ? 6000 : 3500,
            position: "top-center",
            action: {
              label: "View",
              onClick: () => scrollToBottom(),
            },
          }
        );
      }

      if (!isWindowActive) {
        setBgMsgTrigger((t) => t + 1);

        // WhatsApp-style desktop notification with throttling (max 1 per 3s)
        if (notifPrefs.desktop) {
          const myNick = currentUser?.nickname;
          const isMention =
            myNick && new RegExp(`@${myNick}\\b`, "i").test(last.text);

          const fire = (msg: Message, batched: number) => {
            const mention = myNick && new RegExp(`@${myNick}\\b`, "i").test(msg.text);
            const roomLabel = `${room?.emoji ?? "💬"} ${room?.name ?? "Chat"}`;
            const extra = batched > 1 ? ` (+${batched - 1} more)` : "";
            const title = mention
              ? `${roomLabel} — ${msg.nickname} mentioned you${extra}`
              : `${roomLabel}${extra}`;
            sendNotification(title, {
              body: `${msg.nickname}: ${msg.text.slice(0, 140)}`,
              tag: `room-${room?.id}`,
              renotify: true,
              requireInteraction: !!mention,
            } as NotificationOptions);
            notifThrottleRef.current.lastSentAt = Date.now();
            notifThrottleRef.current.countSinceLast = 0;
            notifThrottleRef.current.pending = null;
          };

          const t = notifThrottleRef.current;
          const now = Date.now();
          const THROTTLE_MS = 3000;
          // Mentions always go through immediately (still respecting tag for grouping)
          if (isMention || now - t.lastSentAt >= THROTTLE_MS) {
            if (t.timer) { clearTimeout(t.timer); t.timer = null; }
            fire(last, t.countSinceLast + 1);
          } else {
            t.pending = last;
            t.countSinceLast += 1;
            if (!t.timer) {
              const wait = THROTTLE_MS - (now - t.lastSentAt);
              t.timer = setTimeout(() => {
                t.timer = null;
                if (t.pending) fire(t.pending, t.countSinceLast);
              }, Math.max(wait, 200));
            }
          }
        }
      }
    }
  }, [messages]);

  useBackgroundNotifier({
    unreadCount,
    trigger: bgMsgTrigger,
    soundEnabled: notifPrefs.sound,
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
      if (e.key === "Escape" && replyTo) {
        setReplyTo(null);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [replyTo]);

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
          setMessages((prev) => {
            const hasTemp = prev.some((msg) => msg.id.startsWith("temp-"));
            if (hasTemp) {
              const withoutTemp = prev.filter((msg) => !msg.id.startsWith("temp-"));
              return [...withoutTemp, newMessage];
            }
            if (prev.some((msg) => msg.id === newMessage.id)) return prev;
            return [...prev, newMessage];
          });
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
    if (!messageText.trim() || !currentUser) return;

    const cleanText = sanitizeMessage(messageText.trim());
    if (containsProfanity(messageText.trim())) {
      toast.warning("Your message was filtered for inappropriate language.");
    }

    const mentionMatches = cleanText.match(/@(\w+)/g);
    const mentions = mentionMatches ? mentionMatches.map((m) => m.slice(1)) : [];

    setIsLoading(true);

    const optimisticMessage: Message = {
      id: `temp-${Date.now()}`,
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
      const { error } = await supabase.from("messages").insert({
        room_id: roomId,
        user_id: currentUser.id,
        nickname: currentUser.nickname,
        text: cleanText,
        reply_to: optimisticMessage.reply_to,
        mentions: mentions.length > 0 ? mentions : [],
      });
      if (error) throw error;
    } catch (error) {
      console.error("Error sending message:", error);
      toast.error("Failed to send message");
      setMessages((prev) => prev.filter((msg) => msg.id !== optimisticMessage.id));
    } finally {
      setIsLoading(false);
    }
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
  };

  const isInitialLoading = !room || !messagesLoaded;

  if (currentUser?.is_deleted) {
    return <BannedScreen reason={currentUser?.ban_reason} until={currentUser?.ban_until} />;
  }

  return (
    <div className="flex flex-col h-screen bg-chat-background">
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
          <Button variant="ghost" size="icon" className="h-8 w-8 flex-shrink-0" onClick={() => navigate("/rooms")}>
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
          whisperProps={{
            pendingRequests: whisper.pendingRequests,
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
                <span key={user.user_id} className="inline-flex items-center gap-1 text-xs bg-card px-2 py-1 rounded-full border">
                  <span className="h-1.5 w-1.5 rounded-full bg-green-500" />
                  {user.nickname}
                </span>
              ))}
              {activeUsers.length === 0 && <span className="text-xs text-muted-foreground">No active users</span>}
            </div>
          </div>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 relative overflow-hidden">
        <ScrollArea className="h-full px-2 sm:px-4" ref={scrollAreaRef}>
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
                  <div key={message.id} data-msg-index={index}>
                    {showDateSeparator && <DateSeparator date={formatMessageDate(new Date(message.created_at))} />}
                    <MessageBubble
                      message={message}
                      isOwn={message.user_id === currentUser?.id}
                      onReply={() => setReplyTo(message)}
                      onDelete={handleDeleteMessage}
                      currentUserId={currentUser?.id || ""}
                      replyToMessage={getReplyToMessage(message.reply_to)}
                      onWhisperRequest={whisper.sendRequest}
                      otherActiveCount={stableOtherCount}
                      roomId={roomId}
                      roomName={room?.name}
                    />
                  </div>
                );
              })}
              <div ref={scrollRef} />
            </div>
          )}
        </ScrollArea>
        <ScrollToBottom visible={showScrollBtn} onClick={scrollToBottom} unreadCount={unreadCount} />
      </div>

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
      <div className="border-t p-2 sm:p-4 bg-card relative">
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
            <div data-tour="input" className="flex gap-2 max-w-4xl mx-auto">
              <Input
                placeholder="Type a message... (use @ to mention)"
                value={messageText}
                onChange={handleInputChange}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && mentionQuery === null) {
                    handleSendMessage();
                  }
                }}
                disabled={isLoading}
                className="flex-1 text-sm"
              />
              <Button
                size="icon"
                onClick={handleSendMessage}
                disabled={isLoading || !messageText.trim()}
                className="bg-primary hover:bg-primary/90 flex-shrink-0"
              >
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </>
        )}
      </div>
      <HelpDialog open={showHelp} onOpenChange={setShowHelp} />
      {/* Whisper Chat Overlay */}
      {whisper.activeChat && (
        <WhisperChat
          otherNickname={
            whisper.activeChat.sender_id === currentUser?.id
              ? whisper.activeChat.receiver_nickname
              : whisper.activeChat.sender_nickname
          }
          currentUserId={currentUser?.id || ""}
          messages={whisper.whisperMessages}
          onSend={whisper.sendWhisperMessage}
          onClose={whisper.closeChat}
        />
      )}

      {/* My profile */}
      <UserProfileDialog
        open={showMyProfile}
        onOpenChange={setShowMyProfile}
        userId={currentUser?.id ?? null}
        currentUserId={currentUser?.id}
        onNicknameUpdated={(u) => setCurrentUser(u)}
      />
    </div>
  );
};

export default ChatRoom;
