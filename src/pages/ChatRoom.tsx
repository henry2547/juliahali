import { useEffect, useState, useRef, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ArrowLeft, Send, Reply, Bell, Users, Search, X, HelpCircle, MessageSquareDashed } from "lucide-react";
import { PanicButton } from "@/components/PanicButton";
import { ChatSkeleton } from "@/components/ChatSkeleton";
import { HelpDialog } from "@/components/HelpDialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { MessageBubble } from "@/components/MessageBubble";
import { DateSeparator } from "@/components/DateSeparator";
import { CommunityGuidelines } from "@/components/CommunityGuidelines";
import { PinnedAnnouncement } from "@/components/PinnedAnnouncement";
import { MentionSuggest } from "@/components/MentionSuggest";
import { formatMessageDate, shouldShowDateSeparator } from "@/utils/dateUtils";
import { sanitizeMessage, containsProfanity } from "@/utils/profanityFilter";
import { getRoomTheme } from "@/utils/roomThemes";
import { RealtimeChannel } from "@supabase/supabase-js";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useNotifications } from "@/hooks/useNotifications";
import { useRoomActiveUsers } from "@/hooks/useActiveUsers";
import { useWhisper } from "@/hooks/useWhisper";
import { WhisperInbox } from "@/components/WhisperInbox";
import { WhisperChat } from "@/components/WhisperChat";
import { cn } from "@/lib/utils";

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
  const [messageText, setMessageText] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [messagesLoaded, setMessagesLoaded] = useState(false);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const { permission, requestPermission, sendNotification } = useNotifications();
  const { activeUsers } = useRoomActiveUsers(roomId);
  const [showActiveUsers, setShowActiveUsers] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const whisper = useWhisper(currentUser?.id, currentUser?.nickname);
  const [guidelinesAccepted, setGuidelinesAccepted] = useState(() => {
    return localStorage.getItem("julia-hali-guidelines-accepted") === "true";
  });

  const roomTheme = useMemo(() => getRoomTheme(room?.theme), [room?.theme]);

  // Unique nicknames from active users for @mention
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

    return () => {
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
      }
    };
  }, [roomId]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Keyboard shortcuts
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
    if (scrollRef.current) {
      scrollRef.current.scrollIntoView({ behavior: "smooth" });
    }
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
          if (newMessage.user_id !== currentUser?.id && permission === "granted") {
            sendNotification(`${newMessage.nickname} in ${room?.name}`, {
              body: newMessage.text,
              tag: `message-${newMessage.id}`,
            });
          }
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

    // Extract mentions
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

  const toggleNotifications = async () => {
    if (permission === "granted") toast.info("Notifications are already enabled");
    else if (permission === "denied") toast.error("Please enable notifications in your browser settings");
    else await requestPermission();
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

    // Detect @mention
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

  return (
    <div className="flex flex-col h-screen bg-chat-background">
      {!guidelinesAccepted && <CommunityGuidelines onAccept={handleAcceptGuidelines} />}

      {/* Header */}
      <header className={cn("border-b p-4 flex items-center justify-between shadow-sm", roomTheme.headerBg)}>
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate("/rooms")}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="flex items-center gap-2">
            <span className="text-2xl">{room?.emoji}</span>
            <div>
              <h1 className={cn("font-semibold", roomTheme.accent)}>{room?.name}</h1>
              <p className="text-xs text-muted-foreground">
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
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" onClick={() => setShowSearch(!showSearch)} title="Search messages">
            <Search className="h-5 w-5" />
          </Button>
          <Button variant="ghost" size="icon" onClick={() => setShowActiveUsers(!showActiveUsers)} title="Active users">
            <Users className="h-5 w-5" />
          </Button>
          <Button variant="ghost" size="icon" onClick={toggleNotifications} className={permission === "granted" ? "text-primary" : ""} title="Enable notifications">
            <Bell className="h-5 w-5" />
          </Button>
          <WhisperInbox
            pendingRequests={whisper.pendingRequests}
            acceptedChats={whisper.acceptedChats}
            currentUserId={currentUser?.id || ""}
            onAccept={whisper.acceptRequest}
            onReject={whisper.rejectRequest}
            onOpenChat={whisper.openChat}
          />
          <PanicButton />
          <Button variant="ghost" size="icon" onClick={() => setShowHelp(true)} title="Help & Guide">
            <HelpCircle className="h-5 w-5" />
          </Button>
          <ThemeToggle />
        </div>
      </header>

      {/* Pinned Announcement */}
      {room?.pinned_message && (
        <PinnedAnnouncement message={room.pinned_message} className={roomTheme.accentMuted} />
      )}

      {/* Search Bar */}
      {showSearch && (
        <div className="border-b bg-card px-4 py-2 flex items-center gap-2">
          <Search className="h-4 w-4 text-muted-foreground flex-shrink-0" />
          <Input
            placeholder="Search messages..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-8 text-sm"
            autoFocus
          />
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => { setShowSearch(false); setSearchQuery(""); }}>
            <X className="h-4 w-4" />
          </Button>
        </div>
      )}

      {/* Active Users Panel */}
      {showActiveUsers && (
        <div className="border-b bg-muted/30 px-4 py-3">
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
      <ScrollArea className="flex-1 px-4">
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
                <div key={message.id}>
                  {showDateSeparator && <DateSeparator date={formatMessageDate(new Date(message.created_at))} />}
                  <MessageBubble
                    message={message}
                    isOwn={message.user_id === currentUser?.id}
                    onReply={() => setReplyTo(message)}
                    onDelete={handleDeleteMessage}
                    currentUserId={currentUser?.id || ""}
                    replyToMessage={getReplyToMessage(message.reply_to)}
                    onWhisperRequest={whisper.sendRequest}
                  />
                </div>
              );
            })}
            <div ref={scrollRef} />
          </div>
        )}
      </ScrollArea>

      {/* Reply Preview */}
      {replyTo && (
        <div className="border-t bg-muted/30 p-3 max-w-4xl mx-auto w-full">
          <div className="flex justify-between items-start">
            <div className="text-sm">
              <p className="font-medium text-primary flex items-center gap-2">
                <Reply className="h-4 w-4" />
                Replying to {replyTo.nickname}
              </p>
              <p className="text-xs truncate text-muted-foreground">{replyTo.text}</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setReplyTo(null)}>Cancel</Button>
          </div>
        </div>
      )}

      {/* Input */}
      <div className="border-t p-4 bg-card relative">
        <MentionSuggest
          suggestions={mentionSuggestions}
          onSelect={handleMentionSelect}
          visible={mentionQuery !== null}
        />
        <div className="flex gap-2 max-w-4xl mx-auto">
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
            className="flex-1"
          />
          <Button
            size="icon"
            onClick={handleSendMessage}
            disabled={isLoading || !messageText.trim()}
            className="bg-primary hover:bg-primary/90"
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>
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
    </div>
  );
};

export default ChatRoom;
