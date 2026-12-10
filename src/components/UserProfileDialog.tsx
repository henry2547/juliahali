import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { UserAvatar } from "@/components/UserAvatar";
import { formatMessageTime } from "@/utils/dateUtils";
import { getReclaimToken, setReclaimToken } from "@/utils/reclaimToken";
import {
  MessageSquareDashed,
  CalendarDays,
  Clock,
  Hourglass,
  MessageSquare,
  Pencil,
  Loader2,
  ShieldAlert,
} from "lucide-react";

interface ProfileUser {
  id: string;
  nickname: string;
  created_at: string;
  last_active: string | null;
  expires_at: string | null;
  is_deleted: boolean;
  ban_reason?: string | null;
  ban_until?: string | null;
}

interface UserProfileDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string | null;
  currentUserId?: string;
  onWhisper?: (userId: string, nickname: string) => void;
  /** Moderators see raw ids + ban metadata */
  moderatorView?: boolean;
  onNicknameUpdated?: (user: any) => void;
}

const fmt = (value?: string | null) => {
  if (!value) return "—";
  const d = new Date(value);
  return `${d.toLocaleDateString(undefined, { month: "short", day: "numeric" })} · ${formatMessageTime(d)}`;
};

const Row = ({
  icon: Icon,
  label,
  value,
}: {
  icon: any;
  label: string;
  value: string;
}) => (
  <div className="flex items-center gap-3 rounded-lg border bg-muted/30 px-3 py-2">
    <Icon className="h-4 w-4 text-primary flex-shrink-0" />
    <div className="min-w-0">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="text-sm font-medium truncate">{value}</p>
    </div>
  </div>
);

export const UserProfileDialog = ({
  open,
  onOpenChange,
  userId,
  currentUserId,
  onWhisper,
  moderatorView = false,
  onNicknameUpdated,
}: UserProfileDialogProps) => {
  const [user, setUser] = useState<ProfileUser | null>(null);
  const [loading, setLoading] = useState(false);
  const [messageCount, setMessageCount] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const [newNickname, setNewNickname] = useState("");
  const [saving, setSaving] = useState(false);

  const isSelf = !!userId && userId === currentUserId;

  useEffect(() => {
    if (!open || !userId) return;
    let cancelled = false;
    setLoading(true);
    setEditing(false);
    setNewNickname("");

    (async () => {
      const [{ data }, { count }] = await Promise.all([
        supabase
          .from("users")
          .select("id, nickname, created_at, last_active, expires_at, is_deleted, ban_reason, ban_until")
          .eq("id", userId)
          .maybeSingle(),
        supabase
          .from("messages")
          .select("*", { count: "exact", head: true })
          .eq("user_id", userId)
          .eq("is_deleted", false),
      ]);
      if (cancelled) return;
      setUser((data as ProfileUser) ?? null);
      setMessageCount(count ?? 0);
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [open, userId]);

  const isOnline =
    !!user?.last_active && Date.now() - new Date(user.last_active).getTime() < 5 * 60 * 1000;

  const handleSaveNickname = async () => {
    const nick = newNickname.trim();
    if (nick.length < 3 || nick.length > 20) {
      toast.error("Nickname must be 3-20 characters");
      return;
    }
    if (!user) return;
    setSaving(true);
    try {
      const { data: taken } = await supabase
        .from("active_nicknames")
        .select("nickname")
        .eq("nickname", nick)
        .maybeSingle();
      if (taken) {
        toast.error("This nickname is already taken");
        return;
      }

      await supabase.from("active_nicknames").delete().eq("user_id", user.id);

      const { data: updated, error } = await supabase
        .from("users")
        .update({ nickname: nick })
        .eq("id", user.id)
        .select()
        .single();
      if (error) throw error;

      await supabase.from("active_nicknames").insert({ nickname: nick, user_id: user.id });

      // Keep the recovery key reachable under the new nickname on this device
      const carriedKey = getReclaimToken(user.nickname);
      if (carriedKey) setReclaimToken(nick, carriedKey);

      setUser((u) => (u ? { ...u, nickname: nick } : u));
      onNicknameUpdated?.(updated);
      setEditing(false);
      toast.success("Profile updated");
    } catch (e) {
      console.error("Nickname update failed", e);
      toast.error("Failed to update profile");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader className="sr-only">
          <DialogTitle>User profile</DialogTitle>
          <DialogDescription>Details and quick actions for this user</DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : !user ? (
          <p className="py-10 text-center text-sm text-muted-foreground">Profile unavailable.</p>
        ) : (
          <div className="space-y-4">
            {/* Identity */}
            <div className="flex flex-col items-center gap-2 pt-2">
              <UserAvatar
                nickname={user.nickname}
                size="lg"
                isDeleted={user.is_deleted}
                online={isOnline}
              />
              <div className="text-center">
                <h2
                  className={`text-lg font-semibold ${user.is_deleted ? "text-destructive" : ""}`}
                >
                  {user.nickname}
                </h2>
                <div className="mt-1 flex items-center justify-center gap-2">
                  {user.is_deleted ? (
                    <Badge variant="destructive" className="h-5 text-[10px]">
                      account inactive
                    </Badge>
                  ) : (
                    <Badge variant="secondary" className="h-5 text-[10px]">
                      {isOnline ? "Online now" : "Offline"}
                    </Badge>
                  )}
                  {isSelf && (
                    <Badge variant="outline" className="h-5 text-[10px]">
                      You
                    </Badge>
                  )}
                </div>
              </div>
            </div>

            {/* Edit own profile */}
            {isSelf && !user.is_deleted && (
              <>
                {editing ? (
                  <div className="space-y-2">
                    <Label htmlFor="profile-nickname">New nickname</Label>
                    <Input
                      id="profile-nickname"
                      value={newNickname}
                      onChange={(e) => setNewNickname(e.target.value)}
                      placeholder="Pick a fresh nickname"
                      maxLength={20}
                      disabled={saving}
                    />
                    <div className="flex gap-2">
                      <Button
                        className="flex-1"
                        onClick={handleSaveNickname}
                        disabled={saving || !newNickname.trim()}
                      >
                        {saving ? "Saving…" : "Save changes"}
                      </Button>
                      <Button variant="ghost" onClick={() => setEditing(false)} disabled={saving}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Button variant="outline" className="w-full" onClick={() => setEditing(true)}>
                    <Pencil className="mr-2 h-4 w-4" />
                    Edit profile
                  </Button>
                )}
              </>
            )}

            {/* Whisper */}
            {!isSelf && !user.is_deleted && onWhisper && (
              <Button
                className="w-full"
                onClick={() => {
                  onWhisper(user.id, user.nickname);
                  onOpenChange(false);
                }}
              >
                <MessageSquareDashed className="mr-2 h-4 w-4" />
                Send a whisper
              </Button>
            )}

            <Separator />

            {/* Details */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Row icon={CalendarDays} label="Joined" value={fmt(user.created_at)} />
              <Row icon={Clock} label="Last seen" value={isOnline ? "Active now" : fmt(user.last_active)} />
              <Row icon={MessageSquare} label="Messages" value={`${messageCount ?? 0}`} />
              <Row icon={Hourglass} label="Session expires" value={user.expires_at ? fmt(user.expires_at) : "Never"} />
            </div>

            {moderatorView && (
              <div className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-destructive">
                  <ShieldAlert className="h-3.5 w-3.5" /> Moderator details
                </p>
                <p className="text-[11px] text-muted-foreground break-all">User ID: {user.id}</p>
                <p className="text-[11px] text-muted-foreground">
                  Ban reason: {user.ban_reason || "—"}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Ban until: {user.ban_until ? fmt(user.ban_until) : "—"}
                </p>
              </div>
            )}

            <p className="text-center text-[11px] text-muted-foreground">
              Julia is anonymous — only nicknames and activity times are ever shown.
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
