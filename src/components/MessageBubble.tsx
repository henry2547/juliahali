import { useState, useRef, useCallback } from "react";
import { formatMessageTime } from "@/utils/dateUtils";
import { Reply } from "lucide-react";
import { cn } from "@/lib/utils";
import { ReactionPicker } from "@/components/ReactionPicker";
import { MessageReactions } from "@/components/MessageReactions";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface Message {
  id: string;
  text: string;
  nickname: string;
  user_id: string;
  created_at: string;
  reply_to: string | null;
  edited_at: string | null;
  is_deleted: boolean;
}

interface MessageBubbleProps {
  message: Message;
  isOwn: boolean;
  onReply: () => void;
  onDelete: (messageId: string) => void;
  currentUserId: string;
  replyToMessage?: Message | null;
}

export const MessageBubble = ({ 
  message, 
  isOwn, 
  onReply, 
  currentUserId,
  replyToMessage 
}: MessageBubbleProps) => {
  const [touchStart, setTouchStart] = useState(0);
  const [swipeOffset, setSwipeOffset] = useState(0);
  const [showReactionPicker, setShowReactionPicker] = useState(false);
  const [reactionRefreshKey, setReactionRefreshKey] = useState(0);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const formattedTime = formatMessageTime(new Date(message.created_at));

  const handleLongPressStart = useCallback(() => {
    longPressTimer.current = setTimeout(() => {
      setShowReactionPicker(true);
    }, 500);
  }, []);

  const handleLongPressEnd = useCallback(() => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  }, []);

  const handleReactionSelect = async (emoji: string) => {
    setShowReactionPicker(false);
    if (message.id.startsWith("temp-")) return;

    try {
      // Check if user already reacted with this emoji
      const { data: existing } = await supabase
        .from("message_reactions")
        .select("id")
        .eq("message_id", message.id)
        .eq("user_id", currentUserId)
        .eq("emoji", emoji);

      if (existing && existing.length > 0) {
        // Remove reaction (toggle)
        await supabase.from("message_reactions").delete().eq("id", existing[0].id);
      } else {
        await supabase.from("message_reactions").insert({
          message_id: message.id,
          user_id: currentUserId,
          emoji,
        });
      }
      setReactionRefreshKey((k) => k + 1);
    } catch (error) {
      console.error("Error toggling reaction:", error);
      toast.error("Failed to react");
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchStart(e.touches[0].clientX);
    handleLongPressStart();
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    handleLongPressEnd();
    const currentTouch = e.touches[0].clientX;
    const diff = touchStart - currentTouch;
    if (diff < 0 && diff > -80) {
      setSwipeOffset(-diff);
    }
  };

  const handleTouchEnd = () => {
    handleLongPressEnd();
    if (swipeOffset > 50) {
      onReply();
    }
    setSwipeOffset(0);
    setTouchStart(0);
  };

  return (
    <div className={cn("flex flex-col mb-1 relative", isOwn ? "items-end" : "items-start")}>
      {/* Reaction Picker */}
      {showReactionPicker && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setShowReactionPicker(false)} />
          <div className={cn("absolute bottom-full mb-2 z-50", isOwn ? "right-0" : "left-0")}>
            <ReactionPicker onReactionSelect={handleReactionSelect} />
          </div>
        </>
      )}

      <div className={cn("flex gap-2 items-end relative", isOwn ? "flex-row-reverse" : "flex-row")}>
        {swipeOffset > 0 && (
          <div className="absolute right-full mr-2 flex items-center text-muted-foreground">
            <Reply className="h-5 w-5" />
          </div>
        )}
        
        <div
          ref={bubbleRef}
          className={cn(
            "max-w-[85%] rounded-lg shadow-sm transition-all relative cursor-pointer inline-block",
            isOwn ? "rounded-br-sm rounded-tr-lg" : "rounded-bl-sm rounded-tl-lg"
          )}
          style={{
            transform: `translateX(${swipeOffset}px)`,
            transition: swipeOffset > 0 ? "none" : "transform 0.2s",
          }}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onDoubleClick={() => setShowReactionPicker(true)}
          onContextMenu={(e) => {
            e.preventDefault();
            setShowReactionPicker(true);
          }}
        >
          <div
            className={cn(
              "px-3 py-2 rounded-lg",
              isOwn
                ? "bg-chat-bubble-sent text-chat-bubble-sent-foreground"
                : "bg-chat-bubble-received text-chat-bubble-received-foreground"
            )}
          >
            {!isOwn && (
              <div className="text-xs font-semibold text-primary mb-1">
                {message.nickname}
              </div>
            )}
            
            {replyToMessage && (
              <div className="bg-chat-bubble-reply/50 border-l-4 border-primary/40 rounded p-2 mb-2 text-xs">
                <div className="font-semibold text-primary">{replyToMessage.nickname}</div>
                <div className="opacity-70 truncate">{replyToMessage.text}</div>
              </div>
            )}
            
            <div className="flex flex-wrap items-end gap-x-2">
              <p className="text-sm break-words whitespace-pre-wrap leading-5 inline">
                {message.text}
              </p>
              <span className="text-[10px] opacity-60 ml-auto whitespace-nowrap inline-flex items-center gap-1 translate-y-[1px]">
                {formattedTime}
                {message.edited_at && <span className="italic">edited</span>}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Reactions display below the bubble */}
      <MessageReactions
        messageId={message.id}
        isOwn={isOwn}
        refreshKey={reactionRefreshKey}
      />
    </div>
  );
};
