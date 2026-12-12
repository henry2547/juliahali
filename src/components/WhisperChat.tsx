import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { X, Send, Lock, ShieldCheck, Reply, CheckCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { UserAvatar } from "@/components/UserAvatar";
import { SafetyNumberDialog } from "@/components/SafetyNumberDialog";
import { getGroupPosition, type GroupPosition } from "@/utils/messageGrouping";
import type { SafetyNumber } from "@/utils/e2ee";
import type { WhisperMessage } from "@/utils/whisperMessages";

interface WhisperChatProps {
  otherNickname: string;
  currentUserId: string;
  messages: WhisperMessage[];
  onSend: (text: string, replyTo?: string | null) => void;
  onClose: () => void;
  keyReady?: boolean;
  safetyNumber?: SafetyNumber | null;
}

const SWIPE_THRESHOLD = 48;
const SWIPE_MAX = 88;

const groupRadius = (isOwn: boolean, group: GroupPosition): string => {
  if (isOwn) {
    switch (group) {
      case "first":
        return "rounded-[1.15rem] rounded-br-md";
      case "middle":
        return "rounded-[1.15rem] rounded-tr-md rounded-br-md";
      case "last":
        return "rounded-[1.15rem] rounded-tr-md";
      default:
        return "rounded-[1.15rem]";
    }
  }
  switch (group) {
    case "first":
      return "rounded-[1.15rem] rounded-bl-md";
    case "middle":
      return "rounded-[1.15rem] rounded-tl-md rounded-bl-md";
    case "last":
      return "rounded-[1.15rem] rounded-tl-md";
    default:
      return "rounded-[1.15rem]";
  }
};

interface WhisperBubbleProps {
  message: WhisperMessage;
  isOwn: boolean;
  group: GroupPosition;
  currentUserId: string;
  replyToMessage: WhisperMessage | null;
  highlighted: boolean;
  onReply: () => void;
  onJump: (id: string) => void;
  registerRef: (id: string, node: HTMLDivElement | null) => void;
}

const WhisperBubble = ({
  message,
  isOwn,
  group,
  currentUserId,
  replyToMessage,
  highlighted,
  onReply,
  onJump,
  registerRef,
}: WhisperBubbleProps) => {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startX = useRef<number | null>(null);
  const armedRef = useRef(false);

  const progress = Math.min(1, Math.abs(offset) / SWIPE_THRESHOLD);

  const reset = () => {
    setDragging(false);
    setOffset(0);
    startX.current = null;
    armedRef.current = false;
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    startX.current = e.clientX;
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (startX.current === null) return;
    const delta = e.clientX - startX.current;
    // Swipe towards the centre: left for own bubbles, right for incoming.
    const directional = isOwn ? -delta : delta;
    if (directional <= 0) {
      setOffset(0);
      armedRef.current = false;
      return;
    }
    const next = Math.min(SWIPE_MAX, directional);
    setOffset(next);
    if (next >= SWIPE_THRESHOLD && !armedRef.current) {
      armedRef.current = true;
      navigator.vibrate?.(10);
    } else if (next < SWIPE_THRESHOLD) {
      armedRef.current = false;
    }
  };

  const handlePointerUp = () => {
    if (Math.abs(offset) >= SWIPE_THRESHOLD) {
      navigator.vibrate?.(8);
      onReply();
    }
    reset();
  };

  const time = new Date(message.timestamp).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div
      ref={(node) => registerRef(message.id, node)}
      className={cn(
        "group/bubble relative flex items-end gap-2 px-3 sm:px-4",
        isOwn ? "flex-row-reverse" : "flex-row",
        group === "first" || group === "single" ? "mt-3" : "mt-[3px]",
        highlighted && "reply-flash",
      )}
    >
      {/* Reply affordance that snaps into place past the threshold */}
      <div
        className={cn(
          "pointer-events-none absolute top-1/2 -translate-y-1/2 transition-opacity",
          isOwn ? "left-1" : "right-1",
        )}
        style={{ opacity: progress }}
        aria-hidden
      >
        <span
          className={cn(
            "flex h-7 w-7 items-center justify-center rounded-full border transition-transform duration-200",
            progress >= 1
              ? "scale-110 border-emerald-400/60 bg-emerald-400/20 text-emerald-300"
              : "scale-90 border-white/10 bg-white/5 text-muted-foreground",
          )}
        >
          <Reply className="h-3.5 w-3.5" />
        </span>
      </div>

      {isOwn ? (
        <span className="w-7 flex-shrink-0" aria-hidden />
      ) : group === "last" || group === "single" ? (
        <UserAvatar nickname={message.nickname} size="xs" className="mb-0.5 flex-shrink-0" />
      ) : (
        <span className="w-7 flex-shrink-0" aria-hidden />
      )}

      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={reset}
        onPointerLeave={() => {
          if (dragging) reset();
        }}
        style={{
          transform: `translateX(${offset}px)`,
          transition: dragging
            ? "none"
            : "transform 340ms cubic-bezier(0.22, 1.35, 0.36, 1)",
          touchAction: "pan-y",
        }}
        className={cn(
          "relative max-w-[78%] select-text px-3 py-2 text-sm shadow-[0_1px_2px_rgba(0,0,0,0.25)] sm:max-w-[70%]",
          groupRadius(isOwn, group),
          isOwn
            ? "bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_6px_18px_-8px_rgba(16,185,129,0.65)]"
            : "border border-white/10 bg-white/[0.06] text-foreground backdrop-blur-sm",
        )}
      >
        {replyToMessage && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onJump(replyToMessage.id);
            }}
            className={cn(
              "mb-1.5 flex w-full items-center gap-2 rounded-lg border-l-2 px-2 py-1 text-left",
              replyToMessage.senderId === currentUserId
                ? "border-emerald-400 bg-black/15"
                : "border-violet-400 bg-black/15",
              isOwn ? "text-white/90" : "text-foreground/90",
            )}
            title="Jump to the original message"
          >
            <span className="min-w-0 flex-1">
              <span
                className={cn(
                  "block text-[10px] font-semibold",
                  replyToMessage.senderId === currentUserId
                    ? "text-emerald-200"
                    : "text-violet-300",
                )}
              >
                {replyToMessage.senderId === currentUserId ? "You" : replyToMessage.nickname}
              </span>
              <span className="block truncate text-[11px] opacity-80">
                {replyToMessage.text}
              </span>
            </span>
          </button>
        )}

        <p className="whitespace-pre-wrap break-words leading-5">{message.text}</p>

        <span
          className={cn(
            "mt-0.5 flex items-center justify-end gap-1 text-[10px]",
            isOwn ? "text-white/70" : "text-muted-foreground",
          )}
        >
          {time}
          {isOwn && <CheckCheck className="h-3 w-3" aria-label="Delivered" />}
        </span>
      </div>
    </div>
  );
};

export const WhisperChat = ({
  otherNickname,
  currentUserId,
  messages,
  onSend,
  onClose,
  keyReady = false,
  safetyNumber = null,
}: WhisperChatProps) => {
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<WhisperMessage | null>(null);
  const [showSafety, setShowSafety] = useState(false);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const nodesRef = useRef(new Map<string, HTMLDivElement>());
  const highlightTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => {
      window.removeEventListener("keydown", handler);
      if (highlightTimer.current) clearTimeout(highlightTimer.current);
    };
  }, [onClose]);

  const handleSend = () => {
    if (!text.trim() || !keyReady) return;
    onSend(text.trim(), replyTo?.id ?? null);
    setText("");
    setReplyTo(null);
  };

  const handleJump = (id: string) => {
    const node = nodesRef.current.get(id);
    if (!node) return;
    node.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedId(id);
    if (highlightTimer.current) clearTimeout(highlightTimer.current);
    highlightTimer.current = setTimeout(() => setHighlightedId(null), 1600);
  };

  const registerRef = (id: string, node: HTMLDivElement | null) => {
    if (node) nodesRef.current.set(id, node);
    else nodesRef.current.delete(id);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#0B0F17] text-foreground">
      {/* Violet/indigo aura marks an encrypted Whisper channel */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        <div className="absolute -top-28 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-violet-600/25 blur-3xl" />
        <div className="absolute bottom-0 right-[-6rem] h-64 w-64 rounded-full bg-indigo-600/20 blur-3xl" />
        <div className="absolute bottom-1/3 left-[-5rem] h-56 w-56 rounded-full bg-teal-500/10 blur-3xl" />
      </div>

      {/* Frosted sticky header */}
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#0B0F17]/70 px-3 py-2.5 backdrop-blur-xl sm:px-4">
        <div className="mx-auto flex max-w-2xl items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 flex-shrink-0 text-muted-foreground hover:bg-white/5 hover:text-foreground"
            onClick={onClose}
            title="Close and wipe this Whisper"
          >
            <X className="h-5 w-5" />
          </Button>

          <UserAvatar nickname={otherNickname} size="sm" className="flex-shrink-0" />

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <h2 className="truncate text-sm font-semibold">{otherNickname}</h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-violet-400/30 bg-violet-500/15 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-violet-200">
                <Lock className="h-2.5 w-2.5" /> E2EE
              </span>
            </div>
            <p className="truncate text-[10px] text-muted-foreground">
              {keyReady ? "Encrypted session · keys in this tab only" : "Establishing encrypted channel…"}
            </p>
          </div>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowSafety(true)}
            className="h-8 flex-shrink-0 gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2 text-emerald-200 hover:bg-emerald-400/20 hover:text-emerald-100"
            title="Verify safety number"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span className="text-[10px] font-semibold">
              {safetyNumber ? safetyNumber.code : "Verify"}
            </span>
          </Button>
        </div>
      </header>

      {/* Inline encryption banner */}
      <div
        className={cn(
          "z-10 border-b px-3 py-2 text-center sm:px-4",
          keyReady
            ? "border-emerald-400/10 bg-emerald-400/[0.06]"
            : "border-amber-400/10 bg-amber-400/[0.06]",
        )}
      >
        <p
          className={cn(
            "mx-auto flex max-w-2xl items-center justify-center gap-1.5 text-[11px] leading-snug",
            keyReady ? "text-emerald-200/90" : "animate-pulse text-amber-200/90",
          )}
        >
          <Lock className="h-3 w-3 flex-shrink-0" />
          {keyReady
            ? `End-to-End Encrypted: Only you and ${otherNickname} can read these messages.`
            : "Establishing encrypted channel — your keys stay on this device."}
        </p>
      </div>

      {/* Messages */}
      <div className="relative z-10 flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto max-w-2xl pb-4">
          <div className="flex justify-center py-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/20 bg-violet-500/10 px-2.5 py-1 text-[10px] font-medium text-violet-200/80">
              <Lock className="h-2.5 w-2.5" /> New encrypted session
            </span>
          </div>

          {messages.length === 0 && (
            <div className="px-6 py-10 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-400/20 bg-emerald-400/10">
                <ShieldCheck className="h-6 w-6 text-emerald-300" />
              </div>
              <p className="text-sm font-medium">Only the two of you can read this</p>
              <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">
                Messages are encrypted in your browser before they are sent. Closing
                this Whisper destroys the keys and the conversation.
              </p>
            </div>
          )}

          {messages.map((message, index) => {
            const isOwn = message.senderId === currentUserId;
            const group = getGroupPosition(
              messages,
              index,
              (m) => m.senderId,
              (m) => m.timestamp
            );
            const replyTarget = message.replyTo
              ? messages.find((m) => m.id === message.replyTo) ?? null
              : null;

            return (
              <div
                key={message.id}
                className="animate-message-in"
                style={{ animationDelay: `${Math.min(index, 8) * 24}ms` }}
              >
                <WhisperBubble
                  message={message}
                  isOwn={isOwn}
                  group={group}
                  currentUserId={currentUserId}
                  replyToMessage={replyTarget}
                  highlighted={highlightedId === message.id}
                  onReply={() => setReplyTo(message)}
                  onJump={handleJump}
                  registerRef={registerRef}
                />
              </div>
            );
          })}
          <div ref={scrollRef} />
        </div>
      </div>

      {/* Reply drawer + composer */}
      <div className="relative z-20 border-t border-white/10 bg-[#0B0F17]/80 backdrop-blur-xl">
        {replyTo && (
          <div className="mx-auto flex max-w-2xl items-center gap-2 px-3 pt-2 sm:px-4">
            <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border-l-2 border-violet-400 bg-white/[0.04] px-2 py-1.5">
              <Reply className="h-3.5 w-3.5 flex-shrink-0 text-violet-300" />
              <span className="min-w-0 flex-1">
                <span className="block text-[10px] font-semibold text-violet-300">
                  {replyTo.senderId === currentUserId ? "You" : replyTo.nickname}
                </span>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {replyTo.text}
                </span>
              </span>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 flex-shrink-0 text-muted-foreground hover:bg-white/5"
              onClick={() => setReplyTo(null)}
              title="Cancel reply"
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        )}

        <div className="mx-auto flex max-w-2xl items-end gap-2 px-3 py-3 sm:px-4">
          <div className="flex flex-1 items-center rounded-full border border-white/10 bg-white/[0.06] px-4 shadow-inner focus-within:border-emerald-400/40 focus-within:ring-2 focus-within:ring-emerald-400/20">
            <input
              placeholder={keyReady ? "Type a whisper…" : "Establishing secure channel…"}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              maxLength={2000}
              enterKeyHint="send"
              type="text"
              name="whisper"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              disabled={!keyReady}
              autoFocus
              className="h-11 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed sm:text-sm"
            />
          </div>
          <Button
            size="icon"
            onClick={handleSend}
            disabled={!text.trim() || !keyReady}
            className="h-11 w-11 flex-shrink-0 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-[0_6px_18px_-6px_rgba(16,185,129,0.8)] transition-transform active:scale-95 disabled:opacity-40 disabled:shadow-none"
            title="Send encrypted message"
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <SafetyNumberDialog
        open={showSafety}
        onOpenChange={setShowSafety}
        nickname={otherNickname}
        safetyNumber={safetyNumber}
      />
    </div>
  );
};
