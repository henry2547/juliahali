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
  Smile,
  MoreHorizontal,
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
import type { GroupPosition } from "@/utils/messageGrouping";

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
  groupPosition?: GroupPosition;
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
    return <Clock className="h-3 w-3 opacity-60" aria-label="Sending" />;
  }
  if (isSeen) {
    return <CheckCheck className="h-3.5 w-3.5 text-sky-400" aria-label="Seen" />;
  }
  return <Check className="h-3 w-3 opacity-60" aria-label="Sent" />;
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
      <span
        key={i}
        className="font-semibold underline decoration-current/40 underline-offset-2"
      >
        {part}
      </span>
    ) : (
      <span key={i}>{part}</span>
    )
  );
};

const MenuRow = ({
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
      "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors",
      destructive
        ? "text-destructive hover:bg-destructive/10"
        : "text-foreground/90 hover:bg-muted dark:hover:bg-white/[0.06]"
    )}
  >
    <Icon className="h-[18px] w-[18px] flex-shrink-0" strokeWidth={1.8} />
    <span>{label}</span>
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
  groupPosition = "single",
}: MessageBubbleProps) => {
  const [swipeOffset, setSwipeOffset] = useState(0);
  const [swipeArmed, setSwipeArmed] = useState(false);
  const swipeStartRef = useRef<number | null>(null);
  const [showReactionPicker, setShowReactionPicker] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [reactionRefreshKey, setReactionRefreshKey] = useState(0);
  const [showReportDialog, setShowReportDialog] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [bookmarked, setBookmarked] = useState(() => isBookmarked(message.id));
  const [showProfile, setShowProfile] = useState(false);
  const isDeletedAuthor = message.nickname === "Julia user" || message.is_deleted;
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const formattedTime = formatMessageTime(new Date(message.created_at));
  const isBlurred =
    !isOwn && (message.report_count || 0) >= BLUR_THRESHOLD && !revealed;
  const showIdentity = groupPosition === "single" || groupPosition === "first";

  const closePanels = () => {
    setShowReactionPicker(false);
    setShowMenu(false);
  };

  const handleLongPressStart = useCallback(() => {
    longPressTimer.current = setTimeout(() => {
      setShowMenu(true);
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

  const handleToggleBookmark = () => {
    closePanels();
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
  };

  const SWIPE_THRESHOLD = 52;
  const SWIPE_MAX = 84;
  const swipeProgress = Math.min(1, swipeOffset / SWIPE_THRESHOLD);

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    swipeStartRef.current = e.clientX;
    handleLongPressStart();
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (swipeStartRef.current === null) return;
    const delta = e.clientX - swipeStartRef.current;
    // Swipe towards the centre: left for own bubbles, right for incoming.
    const directional = isOwn ? -delta : delta;
    if (directional <= 0) {
      setSwipeOffset(0);
      setSwipeArmed(false);
      return;
    }
    handleLongPressEnd();
    const next = Math.min(SWIPE_MAX, directional);
    setSwipeOffset(next);
    if (next >= SWIPE_THRESHOLD && !swipeArmed) {
      setSwipeArmed(true);
      navigator.vibrate?.(10);
    } else if (next < SWIPE_THRESHOLD) {
      setSwipeArmed(false);
    }
  };

  const handlePointerUp = () => {
    handleLongPressEnd();
    if (swipeOffset >= SWIPE_THRESHOLD) {
      navigator.vibrate?.(8);
      onReply();
    }
    setSwipeOffset(0);
    setSwipeArmed(false);
    swipeStartRef.current = null;
  };

  // Contextual corners: consecutive messages from the same sender flatten the
  // corners that face each other, WhatsApp/iOS style.
  const groupedRadius = (() => {
    if (isOwn) {
      switch (groupPosition) {
        case "first":
          return "rounded-[20px] rounded-br-md";
        case "middle":
          return "rounded-[20px] rounded-tr-md rounded-br-md";
        case "last":
          return "rounded-[20px] rounded-tr-md";
        default:
          return "rounded-[20px]";
      }
    }
    switch (groupPosition) {
      case "first":
        return "rounded-[20px] rounded-bl-md";
      case "middle":
        return "rounded-[20px] rounded-tl-md rounded-bl-md";
      case "last":
        return "rounded-[20px] rounded-tl-md";
      default:
        return "rounded-[20px]";
    }
  })();

  return (
    <div
      className={cn(
        "group relative flex flex-col",
        isOwn ? "items-end" : "items-start",
        groupPosition === "first" || groupPosition === "single"
          ? "mt-3"
          : "mt-[2px]",
      )}
    >
      {(showReactionPicker || showMenu) && (
        <div
          className="fixed inset-0 z-40"
          onClick={closePanels}
          aria-hidden
        />
      )}

      {/* Author / time header */}
      <div
        className={cn(
          "mb-1 flex w-full items-center gap-2",
          isOwn ? "flex-row-reverse pr-1" : "flex-row pl-1",
        )}
      >
        {showIdentity && (
          <UserAvatar
            nickname={isDeletedAuthor ? "Julia user" : message.nickname}
            size="sm"
            isDeleted={isDeletedAuthor}
            onClick={(e) => {
              e.stopPropagation();
              setShowProfile(true);
            }}
            className="flex-shrink-0"
          />
        )}
        {showIdentity &&
          (isDeletedAuthor ? (
            <span
              className="text-xs font-semibold text-destructive"
              title="This account was deleted"
            >
              Julia user (deleted)
            </span>
          ) : (
            <button
              type="button"
              className="max-w-[9rem] truncate text-xs font-semibold text-[#0e7490] transition-colors hover:underline dark:text-[#00e5ff] sm:max-w-[14rem]"
              onClick={(e) => {
                e.stopPropagation();
                setShowProfile(true);
              }}
              title={`View ${message.nickname}'s profile`}
            >
              @{message.nickname}
            </button>
          ))}
        <span className="text-[11px] font-medium text-muted-foreground/80">
          {formattedTime}
        </span>
        {isOwn && (
          <MessageStatus message={message} otherActiveCount={otherActiveCount} />
        )}
      </div>

      <div
        className={cn(
          "relative flex w-full flex-col",
          isOwn ? "items-end pr-9" : "items-start pl-9",
        )}
      >
        {swipeOffset > 0 && (
          <div
            className={cn(
              "pointer-events-none absolute top-1/2 z-10 -translate-y-1/2",
              isOwn ? "left-1" : "right-1",
            )}
            style={{ opacity: swipeProgress }}
            aria-hidden
          >
            <span
              className={cn(
                "flex h-7 w-7 items-center justify-center rounded-full border transition-transform duration-200",
                swipeArmed
                  ? "scale-110 border-emerald-400/60 bg-emerald-400/20 text-emerald-500 dark:text-emerald-300"
                  : "scale-90 border-border bg-muted text-muted-foreground",
              )}
            >
              <Reply className="h-3.5 w-3.5" />
            </span>
          </div>
        )}

        <div
          className={cn(
            "animate-bubble-pop relative inline-block max-w-[88%] cursor-pointer text-[15px] transition-all sm:max-w-[75%]",
            groupedRadius,
            isOwn
              ? "bg-primary text-primary-foreground shadow-sm dark:border dark:border-[#1f5f63] dark:bg-[#0d2b2d] dark:text-[#e6fffe]"
              : "border border-border/60 bg-card text-card-foreground shadow-sm dark:border-white/10 dark:bg-[#161b22]",
          )}
          style={{
            transform: `translateX(${swipeOffset}px)`,
            transition:
              swipeOffset !== 0
                ? "none"
                : "transform 340ms cubic-bezier(0.22, 1.35, 0.36, 1)",
            touchAction: "pan-y",
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={() => {
            if (swipeStartRef.current !== null) handlePointerUp();
          }}
          onDoubleClick={() => setShowMenu(true)}
          onContextMenu={(e) => {
            e.preventDefault();
            setShowMenu(true);
          }}
        >
          {/* Bubble tail */}
          <span
            aria-hidden
            className={cn(
              "absolute top-2.5 h-2.5 w-2.5 rotate-45 rounded-[2px] bg-inherit",
              isOwn ? "-right-[5px]" : "-left-[5px]",
            )}
          />

          <div
            className={cn(
              "relative rounded-[inherit] px-3.5 py-2",
              isBlurred && "select-none",
            )}
          >
            {/* Blurred content overlay */}
            {isBlurred && (
              <div
                className="absolute inset-0 z-10 flex cursor-pointer items-center justify-center rounded-[inherit] bg-muted/80 backdrop-blur-sm"
                onClick={() => setRevealed(true)}
              >
                <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <Eye className="h-3.5 w-3.5" />
                  Flagged — tap to reveal
                </span>
              </div>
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
                className={cn(
                  "mb-2 flex w-full items-center gap-2 rounded-lg border-l-2 px-2 py-1 text-left text-xs transition-colors",
                  replyToMessage.user_id === currentUserId
                    ? "border-emerald-400"
                    : "border-violet-400",
                  isOwn ? "bg-black/15 text-white/90" : "bg-black/5 dark:bg-black/20",
                )}
              >
                <span className="min-w-0 flex-1">
                  <span
                    className={cn(
                      "block text-[10px] font-semibold",
                      replyToMessage.user_id === currentUserId
                        ? "text-emerald-300"
                        : "text-violet-400 dark:text-violet-300",
                    )}
                  >
                    {replyToMessage.user_id === currentUserId
                      ? "You"
                      : replyToMessage.nickname}
                  </span>
                  <span className="block truncate text-[11px] opacity-80">
                    {replyToMessage.is_deleted
                      ? "message removed"
                      : replyToMessage.text}
                  </span>
                </span>
              </button>
            )}

            {/* Read-time indicator for long messages */}
            {getReadTime(message.text) && (
              <div className="mb-1 text-[10px] italic text-muted-foreground opacity-60">
                {getReadTime(message.text)}
              </div>
            )}

            <div className="flex flex-wrap items-end gap-x-2">
              <p
                className={cn(
                  "inline whitespace-pre-wrap break-words leading-[1.45]",
                  isBlurred && "blur-md",
                  message.is_deleted && "italic opacity-70",
                )}
              >
                {message.is_deleted
                  ? "message removed"
                  : renderMessageText(message.text)}
              </p>
              {message.edited_at && (
                <span className="ml-auto inline-flex translate-y-[1px] items-center gap-1 whitespace-nowrap text-[10px] italic opacity-60">
                  edited
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Reactions sit directly under the bubble */}
        <MessageReactions
          messageId={message.id}
          isOwn={isOwn}
          refreshKey={reactionRefreshKey}
        />

        {/* Reaction / reply / menu actions */}
        <div className="relative mt-1 flex items-center gap-0.5">
          <button
            type="button"
            aria-label="Add reaction"
            title="Add reaction"
            onClick={() => {
              setShowMenu(false);
              setShowReactionPicker((v) => !v);
            }}
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-lg transition-colors",
              showReactionPicker
                ? "bg-secondary text-[#0e7490] dark:bg-[#1e242d] dark:text-[#00e5ff]"
                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground dark:hover:bg-white/[0.06]",
            )}
          >
            <Smile className="h-[18px] w-[18px]" strokeWidth={1.8} />
          </button>
          <button
            type="button"
            aria-label="Reply to message"
            title="Reply"
            onClick={() => {
              closePanels();
              onReply();
            }}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground dark:hover:bg-white/[0.06]"
          >
            <Reply className="h-[18px] w-[18px]" strokeWidth={1.8} />
          </button>
          <button
            type="button"
            aria-label="Message actions"
            title="More actions"
            onClick={() => {
              setShowReactionPicker(false);
              setShowMenu((v) => !v);
            }}
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-lg transition-colors",
              showMenu
                ? "bg-secondary text-foreground dark:bg-[#1e242d]"
                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground dark:hover:bg-white/[0.06]",
            )}
          >
            <MoreHorizontal className="h-[18px] w-[18px]" strokeWidth={1.8} />
          </button>

          {showReactionPicker && (
            <div
              className={cn(
                "absolute bottom-full z-50 mb-2",
                isOwn ? "right-0" : "left-0",
              )}
            >
              <ReactionPicker onReactionSelect={handleReactionSelect} />
            </div>
          )}

          {showMenu && (
            <div
              className={cn(
                "absolute top-full z-50 mt-1 w-52 rounded-2xl border border-border/60 bg-popover p-1.5 shadow-xl dark:border-white/10 dark:bg-[#181c22]",
                isOwn ? "right-0" : "left-0",
              )}
            >
              {!message.id.startsWith("temp-") && !message.is_deleted && (
                <MenuRow
                  icon={Bookmark}
                  label={bookmarked ? "Remove bookmark" : "Save message"}
                  onClick={handleToggleBookmark}
                />
              )}
              <MenuRow
                icon={Copy}
                label="Copy text"
                onClick={async () => {
                  closePanels();
                  try {
                    await navigator.clipboard.writeText(message.text);
                    toast.success("Message copied");
                  } catch {
                    toast.error("Could not copy message");
                  }
                }}
              />
              {isOwn && !message.is_deleted && onEdit && !message.id.startsWith("temp-") && (
                <MenuRow
                  icon={Pencil}
                  label="Edit message"
                  onClick={() => {
                    closePanels();
                    onEdit(message);
                  }}
                />
              )}
              {isOwn && !message.is_deleted && !message.id.startsWith("temp-") && (
                <MenuRow
                  icon={Trash2}
                  label="Delete message"
                  destructive
                  onClick={() => {
                    closePanels();
                    setShowDeleteConfirm(true);
                  }}
                />
              )}
              {!isOwn && !isDeletedAuthor && (
                <>
                  <MenuRow
                    icon={UserRound}
                    label="View profile"
                    onClick={() => {
                      closePanels();
                      setShowProfile(true);
                    }}
                  />
                  <MenuRow
                    icon={Flag}
                    label="Report"
                    destructive
                    onClick={() => {
                      closePanels();
                      setShowReportDialog(true);
                    }}
                  />
                </>
              )}
            </div>
          )}
        </div>
      </div>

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
