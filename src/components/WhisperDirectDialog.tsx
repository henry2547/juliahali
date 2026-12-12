import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Loader2,
  MessageCircleDashed,
  Search,
  ShieldAlert,
  X,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { UserAvatar } from "@/components/UserAvatar";
import { supabase } from "@/integrations/supabase/client";
import type { ActiveUser } from "@/hooks/useActiveUsers";
import { useWhisperContext } from "@/contexts/WhisperProvider";
import { cn } from "@/lib/utils";

interface WhisperDirectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Shared from the dock so only one active-user subscription runs. */
  activeUsers: ActiveUser[];
}

interface Target {
  user_id: string;
  nickname: string;
}

/**
 * Direct Whisper hub: find an active chat member by nickname, start an
 * encrypted session, or resume one already in progress.
 */
export const WhisperDirectDialog = ({
  open,
  onOpenChange,
  activeUsers,
}: WhisperDirectDialogProps) => {
  const whisper = useWhisperContext();
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [target, setTarget] = useState<Target | null>(null);
  const [blocked, setBlocked] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [sending, setSending] = useState(false);

  // Debounce the nickname filter so typing stays smooth on mobile.
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query.trim().toLowerCase()), 220);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setTarget(null);
      setBlocked(null);
    }
  }, [open]);

  const results = useMemo(() => {
    const me = whisper.currentUserId;
    return activeUsers
      .filter((u) => u.user_id !== me && u.nickname !== whisper.currentNickname)
      .filter((u) => !debounced || u.nickname.toLowerCase().includes(debounced))
      .slice(0, 12);
  }, [activeUsers, debounced, whisper.currentUserId, whisper.currentNickname]);

  const selectTarget = async (user: Target) => {
    setTarget(user);
    setBlocked(null);
    setChecking(true);
    try {
      const { data } = await supabase
        .from("users")
        .select("is_deleted, ban_until")
        .eq("id", user.user_id)
        .maybeSingle();
      const banActive = data?.ban_until ? new Date(data.ban_until) > new Date() : false;
      if (data?.is_deleted || banActive) {
        setBlocked(`${user.nickname} can't receive whispers right now.`);
      }
    } catch {
      // A failed lookup should not block a legitimate whisper.
    } finally {
      setChecking(false);
    }
  };

  const startWhisper = async () => {
    if (!target || blocked) return;
    setSending(true);
    await whisper.sendRequest(target.user_id, target.nickname);
    setSending(false);
    setTarget(null);
    setQuery("");
  };

  const accepted = whisper.acceptedChats;
  const incoming = whisper.pendingRequests;
  const outgoing = whisper.outgoingPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md border-border/60 bg-card/95 backdrop-blur-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MessageCircleDashed className="h-5 w-5 text-primary" />
            Whispers
          </DialogTitle>
          <DialogDescription>
            End-to-end encrypted, ephemeral private chats. Nothing is stored.
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a username to whisper…"
            className="pl-9"
          />
        </div>

        {target && (
          <div className="rounded-2xl border border-primary/25 bg-primary/5 p-3">
            <div className="flex items-center gap-3">
              <UserAvatar nickname={target.nickname} size="md" online />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{target.nickname}</p>
                <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Online now
                </p>
              </div>
              <Button
                size="sm"
                onClick={startWhisper}
                disabled={sending || checking || !!blocked}
                className="rounded-full"
              >
                {sending || checking ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  "Start Whisper"
                )}
              </Button>
            </div>
            {blocked && (
              <p className="mt-2 flex items-center gap-1.5 text-[11px] text-destructive">
                <ShieldAlert className="h-3.5 w-3.5" /> {blocked}
              </p>
            )}
          </div>
        )}

        <ScrollArea className="max-h-[45vh]">
          <div className="space-y-1.5 pr-2">
            {results.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                {debounced
                  ? `No active user matches “${query.trim()}”.`
                  : "No one else is online right now."}
              </p>
            ) : (
              results.map((user) => (
                <button
                  key={user.user_id}
                  type="button"
                  onClick={() => void selectTarget(user)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl border px-2.5 py-2 text-left transition-colors",
                    target?.user_id === user.user_id
                      ? "border-primary/40 bg-primary/10"
                      : "border-border/50 bg-background/50 hover:bg-muted/60"
                  )}
                >
                  <UserAvatar nickname={user.nickname} size="sm" online />
                  <span className="min-w-0 flex-1 truncate text-sm">{user.nickname}</span>
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                </button>
              ))
            )}
          </div>
        </ScrollArea>

        {(accepted.length > 0 || incoming.length > 0 || outgoing.length > 0) && (
          <div className="space-y-1.5 border-t border-border/50 pt-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Active whispers
            </p>

            {incoming.map((request) => (
              <div
                key={request.id}
                className="flex items-center gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 px-2.5 py-2"
              >
                <UserAvatar nickname={request.sender_nickname} size="sm" online />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{request.sender_nickname}</p>
                  <p className="text-[10px] text-muted-foreground">wants to whisper</p>
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 text-emerald-500"
                  title="Accept"
                  onClick={() => {
                    // Close the hub first so the encrypted chat is the only thing on screen.
                    onOpenChange(false);
                    void whisper.acceptRequest(request.id);
                  }}
                >
                  <Check className="h-4 w-4" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 text-destructive"
                  title="Decline"
                  onClick={() => void whisper.rejectRequest(request.id)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ))}

            {accepted.map((request) => {
              const other =
                request.sender_id === whisper.currentUserId
                  ? request.receiver_nickname
                  : request.sender_nickname;
              return (
                <button
                  key={request.id}
                  type="button"
                  onClick={() => {
                    whisper.openChat(request);
                    onOpenChange(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-xl border border-border/50 bg-background/50 px-2.5 py-2 text-left transition-colors hover:bg-muted/60"
                >
                  <UserAvatar nickname={other} size="sm" online />
                  <span className="min-w-0 flex-1 truncate text-sm">{other}</span>
                  <Badge variant="secondary" className="text-[10px]">
                    Encrypted
                  </Badge>
                </button>
              );
            })}

            {outgoing.map((request) => (
              <div
                key={request.id}
                className="flex items-center gap-2 rounded-xl border border-border/40 bg-muted/20 px-2.5 py-2 opacity-80"
              >
                <UserAvatar nickname={request.receiver_nickname} size="sm" />
                <span className="min-w-0 flex-1 truncate text-sm">
                  {request.receiver_nickname}
                </span>
                <span className="text-[10px] text-muted-foreground">Waiting…</span>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
