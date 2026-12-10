import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { BAN_REASONS, banUntilFromHours, banUser } from "@/utils/moderationActions";

const DURATIONS: Array<{ value: string; label: string; hours: number | null }> = [
  { value: "1", label: "1 hour", hours: 1 },
  { value: "24", label: "24 hours", hours: 24 },
  { value: "168", label: "7 days", hours: 168 },
  { value: "permanent", label: "Permanent", hours: null },
];

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string | null;
  nickname?: string | null;
  onBanned?: () => void;
}

/** Reason + duration picker for `mod_ban_user`. */
export const BanUserDialog = ({ open, onOpenChange, userId, nickname, onBanned }: Props) => {
  const [reason, setReason] = useState<string>("harassment");
  const [duration, setDuration] = useState<string>("24");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!userId) return;
    setSaving(true);
    const selected = DURATIONS.find((d) => d.value === duration) ?? DURATIONS[1];
    const until = banUntilFromHours(selected.hours);
    const result = await banUser(userId, note.trim() ? `${reason}: ${note.trim()}` : reason, until);
    setSaving(false);

    if (!result.ok) {
      toast.error(result.error ?? "Could not ban this user");
      return;
    }
    toast.success(
      `${nickname ?? "User"} banned${until ? ` until ${new Date(until).toLocaleString()}` : " permanently"}`
    );
    setNote("");
    onOpenChange(false);
    onBanned?.();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Ban {nickname ?? "user"}</DialogTitle>
          <DialogDescription>
            They lose access immediately and their nickname is released.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Reason</Label>
            <Select value={reason} onValueChange={setReason}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {BAN_REASONS.map((r) => (
                  <SelectItem key={r} value={r}>
                    {r}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Duration</Label>
            <Select value={duration} onValueChange={setDuration}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DURATIONS.map((d) => (
                  <SelectItem key={d.value} value={d.value}>
                    {d.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ban-note">Note (optional)</Label>
            <Input
              id="ban-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Short context for the audit trail"
              maxLength={120}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={submit} disabled={saving || !userId}>
            {saving ? "Banning…" : "Ban user"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
