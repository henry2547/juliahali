import { useEffect, useState } from "react";
import { Loader2, MessageSquarePlus, Send } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const MAX_LENGTH = 500;

const CATEGORIES = [
  { value: "bug", label: "Bug Report" },
  { value: "feature", label: "Feature Idea" },
  { value: "safety", label: "Safety & Moderation" },
  { value: "general", label: "General Feedback" },
] as const;

type Category = (typeof CATEGORIES)[number]["value"];

interface FeedbackDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Room the user is in, attached as anonymous context. */
  roomId?: string | null;
}

/**
 * Anonymous feedback → moderation queue.
 *
 * Only the chat profile id, category, message and optional room id are stored;
 * no email, IP or device identifier is ever attached.
 */
export const FeedbackDialog = ({ open, onOpenChange, roomId }: FeedbackDialogProps) => {
  const [category, setCategory] = useState<Category>("general");
  const [message, setMessage] = useState("");
  const [roomName, setRoomName] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!open || !roomId) {
      setRoomName(null);
      return;
    }
    let active = true;
    void (async () => {
      const { data } = await supabase.from("rooms").select("name").eq("id", roomId).maybeSingle();
      if (active) setRoomName(data?.name ?? null);
    })();
    return () => {
      active = false;
    };
  }, [open, roomId]);

  const close = () => {
    onOpenChange(false);
    setMessage("");
    setCategory("general");
  };

  const submit = async () => {
    const text = message.trim();
    if (!text) {
      toast.error("Write a little feedback first");
      return;
    }

    setSending(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not signed in");

      const { data: profile } = await supabase
        .from("users")
        .select("id")
        .eq("auth_uid", user.id)
        .maybeSingle();
      if (!profile) throw new Error("No chat profile");

      const { error } = await supabase.from("feedback").insert({
        user_id: profile.id,
        category,
        message: text.slice(0, MAX_LENGTH),
        room_id: roomId ?? null,
      });
      if (error) {
        // PGRST205 / 42P01: the feedback inbox table has not been created yet.
        if (error.code === "PGRST205" || error.code === "42P01") {
          toast.error(
            "Feedback isn't set up yet — the feedback inbox migration hasn't been applied"
          );
          return;
        }
        throw error;
      }

      toast.success("Thanks — your feedback reached the moderators");
      close();
    } catch (error) {
      console.error("Could not submit feedback:", error);
      toast.error("Could not send feedback right now — please try again later");
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent className="max-w-md border-border/60 bg-card/95 backdrop-blur-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MessageSquarePlus className="h-5 w-5 text-primary" />
            Send feedback
          </DialogTitle>
          <DialogDescription>
            Anonymous and private — moderators see your message, never your identity.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Category
            </p>
            <div className="flex flex-wrap gap-1.5">
              {CATEGORIES.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setCategory(option.value)}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                    category === option.value
                      ? "border-primary/40 bg-primary/15 text-primary"
                      : "border-border/60 bg-background/60 text-muted-foreground hover:bg-muted"
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Textarea
              value={message}
              onChange={(e) => setMessage(e.target.value.slice(0, MAX_LENGTH))}
              placeholder="Tell us what's on your mind…"
              rows={5}
              maxLength={MAX_LENGTH}
              className="resize-none bg-background/60"
            />
            <p className="text-right text-[11px] text-muted-foreground">
              {message.length}/{MAX_LENGTH}
            </p>
          </div>

          {(roomName || roomId) && (
            <p className="rounded-xl border border-border/50 bg-muted/30 px-3 py-2 text-[11px] text-muted-foreground">
              Room context attached: <span className="font-medium">{roomName ?? "this room"}</span> ·{" "}
              {new Date().toLocaleString()}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={close} disabled={sending}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={sending || !message.trim()}>
              {sending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Send className="mr-2 h-4 w-4" />
              )}
              Send feedback
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
