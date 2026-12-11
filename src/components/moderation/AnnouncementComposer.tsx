import { useEffect, useState } from "react";
import { Loader2, Megaphone, Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface RoomOption {
  id: string;
  name: string;
}

interface AnnouncementComposerProps {
  /** Pre-selects the room the moderator is currently viewing. */
  defaultRoomId?: string | null;
  onSent?: () => void;
  className?: string;
}

const EXPIRY_OPTIONS = [
  { value: "1h", label: "1 hour" },
  { value: "6h", label: "6 hours" },
  { value: "24h", label: "24 hours" },
  { value: "sticky", label: "Until dismissed" },
] as const;

type Expiry = (typeof EXPIRY_OPTIONS)[number]["value"];

const expiryDate = (expiry: Expiry): string | null => {
  if (expiry === "sticky") return null;
  const hours = expiry === "1h" ? 1 : expiry === "6h" ? 6 : 24;
  return new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
};

/**
 * Compose a moderator notice for one room or every room. Delivery is a single
 * insert; open chat rooms pick it up through the realtime announcements channel.
 */
export const AnnouncementComposer = ({
  defaultRoomId,
  onSent,
  className,
}: AnnouncementComposerProps) => {
  const [rooms, setRooms] = useState<RoomOption[]>([]);
  const [scope, setScope] = useState<"room" | "all">(defaultRoomId ? "room" : "all");
  const [roomId, setRoomId] = useState<string>(defaultRoomId ?? "");
  const [title, setTitle] = useState("Community Notice");
  const [body, setBody] = useState("");
  const [expiry, setExpiry] = useState<Expiry>("24h");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      const { data } = await supabase.from("rooms").select("id, name").order("name");
      if (active) setRooms((data ?? []) as RoomOption[]);
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (defaultRoomId) {
      setRoomId(defaultRoomId);
      setScope("room");
    }
  }, [defaultRoomId]);

  const send = async () => {
    const cleanTitle = title.trim().slice(0, 80);
    const cleanBody = body.trim().slice(0, 1000);
    if (!cleanTitle || !cleanBody) {
      toast.error("Add a title and a message");
      return;
    }
    if (scope === "room" && !roomId) {
      toast.error("Choose the room this notice is for");
      return;
    }

    setSending(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      const { error } = await supabase.from("announcements").insert({
        title: cleanTitle,
        body: cleanBody,
        target_room_id: scope === "room" ? roomId : null,
        created_by: user?.id ?? null,
        expires_at: expiryDate(expiry),
      });
      if (error) throw error;

      toast.success(scope === "all" ? "Broadcast sent to every room" : "Notice sent to the room");
      setBody("");
      onSent?.();
    } catch (error) {
      console.error("Could not send announcement:", error);
      toast.error(
        "Could not send the announcement — apply the feedback/announcements migration first"
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <Card className={cn("border-border/60 bg-card/70 backdrop-blur-sm", className)}>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Megaphone className="h-4 w-4 text-amber-500" />
          New announcement
        </CardTitle>
        <CardDescription>
          Shown as a dismissible amber banner in every affected room and on the room list, live.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { value: "all", label: "All rooms" },
            { value: "room", label: "Current room only" },
          ].map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setScope(option.value as "room" | "all")}
              className={cn(
                "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                scope === option.value
                  ? "border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-amber-300"
                  : "border-border/60 bg-background/60 text-muted-foreground hover:bg-muted"
              )}
            >
              {option.label}
            </button>
          ))}
        </div>

        {scope === "room" && (
          <div className="space-y-1.5">
            <Label className="text-xs">Room</Label>
            <Select value={roomId} onValueChange={setRoomId}>
              <SelectTrigger>
                <SelectValue placeholder="Choose a room" />
              </SelectTrigger>
              <SelectContent>
                {rooms.map((room) => (
                  <SelectItem key={room.id} value={room.id}>
                    {room.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <div className="space-y-1.5">
          <Label className="text-xs">Title</Label>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value.slice(0, 80))}
            placeholder="Community Notice"
          />
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs">Message</Label>
          <Textarea
            value={body}
            onChange={(e) => setBody(e.target.value.slice(0, 1000))}
            rows={5}
            placeholder={"What do people need to know?\n\n• Bullet points work too."}
            className="resize-none"
          />
          <p className="text-right text-[11px] text-muted-foreground">{body.length}/1000</p>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs">Expires</Label>
          <div className="flex flex-wrap gap-1.5">
            {EXPIRY_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setExpiry(option.value)}
                className={cn(
                  "rounded-full border px-3 py-1 text-[11px] transition-colors",
                  expiry === option.value
                    ? "border-primary/40 bg-primary/10 text-primary"
                    : "border-border/60 bg-background/60 text-muted-foreground hover:bg-muted"
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <Button onClick={send} disabled={sending} className="w-full">
          {sending ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Send className="mr-2 h-4 w-4" />
          )}
          Send announcement
        </Button>
      </CardContent>
    </Card>
  );
};
