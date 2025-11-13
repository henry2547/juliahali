import { useState, useRef, useEffect } from "react";
import { formatMessageTime } from "@/utils/dateUtils";
import { Reply, Check, CheckCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { ReactionPicker } from "./ReactionPicker";
import { MessageReactions } from "./MessageReactions";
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
  const [showReactionPicker, setShowReactionPicker] = useState(false);
  const [touchStart, setTouchStart] = useState(0);
  const [touchEnd, setTouchEnd] = useState(0);
  const [swipeOffset, setSwipeOffset] = useState(0);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const [reactionVersion, setReactionVersion] = useState(0);

  const formattedTime = formatMessageTime(new Date(message.created_at));

  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchStart(e.touches[0].clientX);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const currentTouch = e.touches[0].clientX;
    setTouchEnd(currentTouch);
    
    const diff = touchStart - currentTouch;
    // Only allow swipe right (negative diff) and limit to 80px
    if (diff < 0 && diff > -80) {
      setSwipeOffset(-diff);
    }
  };

  const handleTouchEnd = () => {
    if (swipeOffset > 50) {
      onReply();
    }
    setSwipeOffset(0);
    setTouchStart(0);
    setTouchEnd(0);
  };

  const handleLongPress = () => {
    setShowReactionPicker(true);
  };

  const handleReactionSelect = async (emoji: string) => {
    // Prevent reacting to messages that haven't been saved yet (temporary IDs)
    const isUuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      message.id
    );
    if (!isUuidV4) {
      toast.info("Please wait, message is sending...");
      setShowReactionPicker(false);
      return;
    }

    try {
      // Check if user already reacted with this emoji
      const { data: existing } = await supabase
        .from("message_reactions")
        .select("id")
        .eq("message_id", message.id)
        .eq("user_id", currentUserId)
        .eq("emoji", emoji)
        .maybeSingle();

      if (existing) {
        await supabase
          .from("message_reactions")
          .delete()
          .eq("id", existing.id);
        setReactionVersion((v) => v + 1);
      } else {
        await supabase.from("message_reactions").insert({
          message_id: message.id,
          user_id: currentUserId,
          emoji,
        });
        setReactionVersion((v) => v + 1);
      }
    } catch (error) {
      console.error("Error handling reaction:", error);
      toast.error("Failed to add reaction");
    } finally {
      setShowReactionPicker(false);
    }
  };

  useEffect(() => {
    let pressTimer: NodeJS.Timeout;

    const handleStart = () => {
      pressTimer = setTimeout(handleLongPress, 500);
    };

    const handleEnd = () => {
      clearTimeout(pressTimer);
    };

    const element = bubbleRef.current;
    if (element) {
      element.addEventListener("mousedown", handleStart);
      element.addEventListener("mouseup", handleEnd);
      element.addEventListener("mouseleave", handleEnd);
      element.addEventListener("touchstart", handleStart);
      element.addEventListener("touchend", handleEnd);
    }

    return () => {
      clearTimeout(pressTimer);
      if (element) {
        element.removeEventListener("mousedown", handleStart);
        element.removeEventListener("mouseup", handleEnd);
        element.removeEventListener("mouseleave", handleEnd);
        element.removeEventListener("touchstart", handleStart);
        element.removeEventListener("touchend", handleEnd);
      }
    };
  }, []);

  return (
    <div className={cn("flex gap-2 items-end mb-1 relative", isOwn ? "flex-row-reverse" : "flex-row")}>
      {swipeOffset > 0 && (
        <div className="absolute right-full mr-2 flex items-center text-muted-foreground">
          <Reply className="h-5 w-5" />
        </div>
      )}
      
      <div
        ref={bubbleRef}
        className={cn(
          "max-w-[75%] rounded-lg shadow-sm transition-all relative",
          isOwn ? "rounded-br-none" : "rounded-bl-none"
        )}
        style={{
          transform: `translateX(${swipeOffset}px)`,
          transition: swipeOffset > 0 ? "none" : "transform 0.2s",
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onClick={() => setShowReactionPicker(true)}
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
          
          <p className="text-sm break-words whitespace-pre-wrap leading-5">
            {message.text}
          </p>
          
          <div className={cn(
            "flex items-center gap-1 mt-1 text-[10px] opacity-70",
            isOwn ? "justify-end" : "justify-start"
          )}>
            <span>{formattedTime}</span>
            {isOwn && (
              <CheckCheck className="h-3 w-3" />
            )}
            {message.edited_at && (
              <span className="italic">edited</span>
            )}
          </div>
        </div>

        <MessageReactions messageId={message.id} isOwn={isOwn} refreshKey={reactionVersion} />

        {showReactionPicker && (
          <div className={cn(
            "absolute bottom-full mb-2 z-50 max-w-[92vw]",
            isOwn ? "right-0" : "left-0"
          )}>
            <ReactionPicker onReactionSelect={handleReactionSelect} />
          </div>
        )}
      </div>

      {showReactionPicker && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setShowReactionPicker(false)}
        />
      )}
    </div>
  );
};