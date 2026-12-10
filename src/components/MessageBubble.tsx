import { useState, useRef, useCallback, useEffect } from "react";
import { formatMessageTime } from "@/utils/dateUtils";
import {
  Reply,
  Flag,
  Eye,
  Check,
  CheckCheck,
  Clock,
  Bookmark,
  Copy,
  Pencil,
  Trash2,
  UserRound,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { ReactionPicker } from "@/components/ReactionPicker";
import { MessageReactions } from "@/components/MessageReactions";
import { ReportDialog } from "@/components/ReportDialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { isBookmarked, toggleBookmark } from "@/utils/bookmarks";
import { UserAvatar } from "@/components/UserAvatar";
import { UserProfileDialog } from "@/components/UserProfileDialog";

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

interface MessageBubbleProps {
  message: Message;
  isOwn: boolean;
  onReply: () => void;
  onDelete: (messageId: string) => void;
  onEdit?: (message: Message) => void;
  onJumpToReply?: (messageId: string) => void;
  currentUserId: string;
  replyToMessage?: Message | null;
  onWhisperRequest?: (userId: string, nickname: string) => void;
  otherActiveCount?: number;
  roomId?: string;
  roomName?: string;
}

const SEEN_COOLDOWN_MS = 4000;

const MessageStatus = ({
  message,
  otherActiveCount,
}: {
  message: Message;
  otherActiveCount: number;
}) => {
  const isSending = message.id.startsWith("temp-");
  const ageMs = Date.now() - new Date(message.created_at).getTime();
  const candidateSeen = !isSending && otherActiveCount > 0 && ageMs > 1500;

  // Cooldown: once status changes, lock it for SEEN_COOLDOWN_MS to prevent flicker
  const [displaySeen, setDisplaySeen] = useState(candidateSeen);
  const lastChangeRef = useRef<number>(0);
  const pendingRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (candidateSeen === displaySeen) return;
    const now = Date.now();
    const elapsed = now - lastChangeRef.current;
    const wait = Math.max(0, SEEN_COOLDOWN_MS - elapsed);

    if (pendingRef.current) clearTimeout(pendingRef.current);
    pendingRef.current = setTimeout(() => {
      setDisplaySeen(candidateSeen);
      lastChangeRef.current = Date.now();
    }, wait);

    return () => {
      if (pendingRef.current) clearTimeout(pendingRef.current);
    };
  }, [candidateSeen, displaySeen]);

  const isSeen = displaySeen;

  if (isSending) {
    return (
      <Clock
        className="h-3 w-3 opacity-60"
        aria-label="Sending"
      />
    );
  }
  if (isSeen) {
    return (
      <CheckCheck
        className="h-3.5 w-3.5 text-sky-400"
        aria-label="Seen"
      />
    );
  }
  return (
    <Check
      className="h-3 w-3 opacity-60"
      aria-label="Sent"
    />
  );
};

const BLUR_THRESHOLD = 2;
const WORDS_PER_MINUTE = 200;

const getReadTime = (text: string): string | null => {
  const words = text.trim().split(/\s+/).length;
  if (words < 40) return null;
  const mins = Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
  return `${mins} min read`;
};

const renderMessageText = (text: string) => {
  const parts = text.split(/(@\w+)/g);
  return parts.map((part, i) =>
    /^@\w+$/.test(part) ? (
      <span key={i} className="text-blue-500 font-semibold">{part}</span>
    ) : (
      <span key={i}>{part}</span>
    )
  );
};

const BubbleTail = ({ isOwn }: { isOwn: boolean }) => (
  <svg
    width="8"
    height="13"
    viewBox="0 0 8 13"
    className={cn(
      "absolute bottom-0",
      isOwn ? "-right-[7px]" : "-left-[7px]",
      isOwn ? "scale-x-[-1]" : ""
    )}
  >
    <path
      d="M0 0 C0 0, 0 13, 8 13 L0 13 Z"
      className={isOwn ? "fill-chat-bubble-sent" : "fill-chat-bubble-received"}
    />
  </svg>
);

const ActionRow = ({
  icon: Icon,
  label,
  onClick,
  destructive = false,
}: {
  icon: typeof Reply;
  label: string;
  onClick: () => void;
  destructive?: boolean;
}) => (
  <button
    type="button"
    onClick={onClick}
    className={cn(
      "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-muted",
      destructive && "text-destructive hover:bg-destructive/10"
    )}
  >
    <Icon className="h-3.5 w-3.5" />
    {label}
  </button>
);

export const MessageBubble = ({ 
  message, 
  isOwn, 
  onReply, 
  onDelete,
  onEdit,
  onJumpToReply,
  currentUserId,
  replyToMessage,
  onWhisperRequest,
  otherActiveCount = 0,
  roomId,
  roomName,
}: MessageBubbleProps) => {
  const [touchStart, setTouchStart] = useState(0);
  const [swipeOffset, setSwipeOffset] = useState(0);
  const [showReactionPicker, setShowReactionPicker] = useState(false);
  const [reactionRefreshKey, setReactionRefreshKey] = useState(0);
  const [showReportDialog, setShowReportDialog] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [bookmarked, setBookmarked] = useState(() => isBookmarked(message.id));
  const [showProfile, setShowProfile] = useState(false);
  const isDeletedAuthor = message.nickname === "Julia user" || message.is_deleted;
  const bubbleRef = useRef<HTMLDivElement>(null);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const formattedTime = formatMessageTime(new Date(message.created_at));
  const isBlurred = !isOwn && (message.report_count || 0) >= BLUR_THRESHOLD && !revealed;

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
      const { data: existing } = await supabase
        .from("message_reactions")
        .select("id")
        .eq("message_id", message.id)
        .eq("user_id", currentUserId)
        .eq("emoji", emoji);

      if (existing && existing.length > 0) {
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
    // Only allow swipe in the reply direction (left for own, right for others),
    // and clamp so the bubble never overflows the viewport.
    if (isOwn) {
      if (diff > 0 && diff < 80) setSwipeOffset(-diff);
    } else {
      if (diff < 0 && diff > -80) setSwipeOffset(-diff);
    }
  };

  const handleTouchEnd = () => {
    handleLongPressEnd();
    if (Math.abs(swipeOffset) > 50) {
      onReply();
    }
    setSwipeOffset(0);
    setTouchStart(0);
  };

  return (
    <div className={cn("flex flex-col mb-1 relative overflow-x-hidden", isOwn ? "items-end" : "items-start")}>
      {/* Long-press / right-click menu: reactions + message actions */}
      {showReactionPicker && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setShowReactionPicker(false)} />
          <div
            className={cn(
              "absolute bottom-full z-50 mb-2 w-60 max-w-[calc(100vw-2rem)] rounded-xl border bg-popover p-2 shadow-lg",
              isOwn ? "right-0" : "left-0"
            )}
          >
            <ReactionPicker onReactionSelect={handleReactionSelect} />
            <div className="mt-2 grid gap-0.5 border-t pt-2">
              <ActionRow
                icon={Reply}
                label="Reply"
                onClick={() => {
                  setShowReactionPicker(false);
                  onReply();
                }}
              />
              <ActionRow
                icon={Copy}
                label="Copy text"
                onClick={async () => {
                  setShowReactionPicker(false);
                  try {
                    await navigator.clipboard.writeText(message.text);
                    toast.success("Message copied");
                  } catch {
                    toast.error("Could not copy message");
                  }
                }}
              />
              {isOwn && !message.is_deleted && onEdit && !message.id.startsWith("temp-") && (
                <ActionRow
                  icon={Pencil}
                  label="Edit message"
                  onClick={() => {
                    setShowReactionPicker(false);
                    onEdit(message);
                  }}
                />
              )}
              {isOwn && !message.is_deleted && !message.id.startsWith("temp-") && (
                <ActionRow
                  icon={Trash2}
                  label="Delete message"
                  destructive
                  onClick={() => {
                    setShowReactionPicker(false);
                    setShowDeleteConfirm(true);
                  }}
                />
              )}
              {!isOwn && !isDeletedAuthor && (
                <>
                  <ActionRow
                    icon={UserRound}
                    label="View profile"
                    onClick={() => {
                      setShowReactionPicker(false);
                      setShowProfile(true);
                    }}
                  />
                  <ActionRow
                    icon={Flag}
                    label="Report message"
                    destructive
                    onClick={() => {
                      setShowReactionPicker(false);
                      setShowReportDialog(true);
                    }}
                  />
                </>
              )}
            </div>
          </div>
        </>
      )}

      <div className={cn("flex gap-2 items-end relative max-w-full", isOwn ? "flex-row-reverse" : "flex-row")}>
        {swipeOffset !== 0 && (
          <div className={cn("absolute flex items-center text-muted-foreground pointer-events-none", isOwn ? "left-full ml-2" : "right-full mr-2")}>
            <Reply className="h-5 w-5" />
          </div>
        )}
        <UserAvatar
          nickname={isDeletedAuthor ? "Julia user" : message.nickname}
          size="xs"
          isDeleted={isDeletedAuthor}
          onClick={(e) => {
            e.stopPropagation();
            setShowProfile(true);
          }}
          className="mb-1"
        />

        <div
          ref={bubbleRef}
          className={cn(
            "animate-bubble-pop max-w-[85%] rounded-lg shadow-sm transition-all relative cursor-pointer inline-block group sm:max-w-[75%]",
            isOwn ? "rounded-br-none rounded-tr-lg" : "rounded-bl-none rounded-tl-lg"
          )}
          style={{
            transform: `translateX(${swipeOffset}px)`,
            transition: swipeOffset !== 0 ? "none" : "transform 0.2s",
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
          {/* SVG Bubble Tail */}
          <BubbleTail isOwn={isOwn} />

          <div
            className={cn(
              "px-3 py-2 rounded-lg relative",
              isOwn
                ? "bg-chat-bubble-sent text-chat-bubble-sent-foreground rounded-br-none"
                : "bg-chat-bubble-received text-chat-bubble-received-foreground rounded-bl-none",
              isBlurred && "select-none"
            )}
          >
            {/* Blurred content overlay */}
            {isBlurred && (
              <div
                className="absolute inset-0 rounded-lg flex items-center justify-center z-10 bg-muted/80 backdrop-blur-sm cursor-pointer"
                onClick={() => setRevealed(true)}
              >
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground font-medium">
                  <Eye className="h-3.5 w-3.5" />
                  Flagged — tap to reveal
                </span>
              </div>
            )}

            {!isOwn && (
              isDeletedAuthor ? (
                <span
                  className="text-xs font-semibold text-destructive mb-1 inline-block"
                  title="This account was deleted"
                >
                  Julia user (deleted)
                </span>
              ) : (
                <button
                  className="text-xs font-semibold text-primary mb-1 hover:underline cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowProfile(true);
                  }}
                  title={`View ${message.nickname}'s profile`}
                >
                  {message.nickname}
                </button>
              )
            )}
            
            {replyToMessage && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onJumpToReply?.(replyToMessage.id);
                }}
                disabled={!onJumpToReply}
                title="Jump to the original message"
                className="mb-2 flex w-full flex-col gap-0.5 rounded border-l-4 border-primary/50 bg-chat-bubble-reply/60 p-2 text-left text-xs transition-colors enabled:hover:bg-chat-bubble-reply"
              >
                <span className="font-semibold text-primary">{replyToMessage.nickname}</span>
                <span className="line-clamp-2 opacity-70">
                  {replyToMessage.is_deleted ? "message removed" : replyToMessage.text}
                </span>
              </button>
            )}

            {/* Read-time indicator for long messages */}
            {getReadTime(message.text) && (
              <div className="text-[10px] text-muted-foreground opacity-60 mb-1 italic">
                {getReadTime(message.text)}
              </div>
            )}
            
            <div className="flex flex-wrap items-end gap-x-2">
              <p className={cn("text-sm break-words whitespace-pre-wrap leading-5 inline", isBlurred && "blur-md", message.is_deleted && "italic opacity-70")}>
                {message.is_deleted ? "message removed" : renderMessageText(message.text)}
              </p>
              <span className="text-[10px] opacity-60 ml-auto whitespace-nowrap inline-flex items-center gap-1 translate-y-[1px]">
                {formattedTime}
                {message.edited_at && <span className="italic">edited</span>}
                {isOwn && (
                  <MessageStatus
                    message={message}
                    otherActiveCount={otherActiveCount}
                  />
                )}
              </span>
            </div>
          </div>

          {/* Bookmark button — both own and other, hide for sending/deleted */}
          {!message.id.startsWith("temp-") && !message.is_deleted && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                const now = toggleBookmark({
                  id: message.id,
                  text: message.text,
                  nickname: message.nickname,
                  roomId: roomId || "",
                  roomName,
                  savedAt: new Date().toISOString(),
                });
                setBookmarked(now);
                toast.success(now ? "Saved to bookmarks" : "Removed from bookmarks");
              }}
              className={cn(
                "absolute -top-2 transition-opacity bg-card border rounded-full p-1 shadow-sm hover:bg-primary/10",
                isOwn ? "-left-2" : "-right-2",
                bookmarked
                  ? "opacity-100"
                  : "opacity-0 group-hover:opacity-100"
              )}
              title={bookmarked ? "Remove bookmark" : "Bookmark message"}
            >
              <Bookmark
                className={cn(
                  "h-3 w-3",
                  bookmarked ? "fill-primary text-primary" : "text-muted-foreground hover:text-primary"
                )}
              />
            </button>
          )}

          {/* Report button - visible on hover for non-own messages */}
          {!isOwn && !message.id.startsWith("temp-") && !isDeletedAuthor && (
            <button
              onClick={(e) => { e.stopPropagation(); setShowReportDialog(true); }}
              className="absolute -bottom-2 -right-2 opacity-0 group-hover:opacity-100 transition-opacity bg-card border rounded-full p-1 shadow-sm hover:bg-destructive/10"
              title="Report message"
            >
              <Flag className="h-3 w-3 text-muted-foreground hover:text-destructive" />
            </button>
          )}
        </div>
      </div>

      {/* Reactions display below the bubble */}
      <MessageReactions
        messageId={message.id}
        isOwn={isOwn}
        refreshKey={reactionRefreshKey}
      />

      {/* Delete confirmation */}
      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this message?</AlertDialogTitle>
            <AlertDialogDescription>
              It will be removed for everyone in the room. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => onDelete(message.id)}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Report Dialog */}
      <ReportDialog
        open={showReportDialog}
        onOpenChange={setShowReportDialog}
        messageId={message.id}
        currentUserId={currentUserId}
      />

      {/* User Profile Dialog */}
      <UserProfileDialog
        open={showProfile}
        onOpenChange={setShowProfile}
        userId={message.user_id}
        currentUserId={currentUserId}
        onWhisper={onWhisperRequest}
      />
    </div>
  );
};
