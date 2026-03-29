import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface ReportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  messageId: string;
  currentUserId: string;
}

const REASONS = [
  { value: "harassment", label: "Harassment or bullying" },
  { value: "hate_speech", label: "Hate speech or discrimination" },
  { value: "self_harm", label: "Self-harm or dangerous content" },
  { value: "spam", label: "Spam or advertising" },
  { value: "inappropriate", label: "Inappropriate content" },
];

export const ReportDialog = ({ open, onOpenChange, messageId, currentUserId }: ReportDialogProps) => {
  const [reason, setReason] = useState("inappropriate");
  const [loading, setLoading] = useState(false);

  const handleReport = async () => {
    setLoading(true);
    try {
      const { error } = await supabase.from("message_reports").insert({
        message_id: messageId,
        reporter_id: currentUserId,
        reason,
      });
      if (error) {
        if (error.code === "23505") {
          toast.info("You've already reported this message");
        } else {
          throw error;
        }
      } else {
        toast.success("Message reported. Thank you for keeping the community safe.");
      }
      onOpenChange(false);
    } catch (err) {
      console.error("Error reporting:", err);
      toast.error("Failed to submit report");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Report Message</DialogTitle>
          <DialogDescription>Why are you reporting this message?</DialogDescription>
        </DialogHeader>
        <RadioGroup value={reason} onValueChange={setReason} className="space-y-2">
          {REASONS.map((r) => (
            <div key={r.value} className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50">
              <RadioGroupItem value={r.value} id={r.value} />
              <Label htmlFor={r.value} className="cursor-pointer text-sm">{r.label}</Label>
            </div>
          ))}
        </RadioGroup>
        <Button onClick={handleReport} disabled={loading} className="w-full mt-2">
          {loading ? "Submitting..." : "Submit Report"}
        </Button>
      </DialogContent>
    </Dialog>
  );
};
