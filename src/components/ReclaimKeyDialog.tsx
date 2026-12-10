import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Copy, Download, KeyRound, ShieldAlert, Check } from "lucide-react";
import { toast } from "sonner";
import { downloadReclaimKey, formatReclaimKey } from "@/utils/reclaimToken";

interface ReclaimKeyDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  nickname: string;
  token: string;
  /** Optional primary action, e.g. "Continue to rooms". */
  onContinue?: () => void;
  continueLabel?: string;
  /** Hide the close (X) button when the key must be saved first. */
  dismissible?: boolean;
}

export const ReclaimKeyDialog = ({
  open,
  onOpenChange,
  nickname,
  token,
  onContinue,
  continueLabel = "Continue",
  dismissible = true,
}: ReclaimKeyDialogProps) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(token);
      setCopied(true);
      toast.success("Recovery key copied");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Could not copy — select the key and copy it manually");
    }
  };

  const handleDownload = () => {
    downloadReclaimKey(nickname, token);
    toast.success("Recovery key downloaded");
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !dismissible) return;
        onOpenChange(next);
      }}
    >
      <DialogContent
        className="max-w-md"
        onInteractOutside={(e) => {
          if (!dismissible) e.preventDefault();
        }}
        onEscapeKeyDown={(e) => {
          if (!dismissible) e.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-primary" />
            Your recovery key
          </DialogTitle>
          <DialogDescription>
            This 64-character key is the only way to get <strong>{nickname}</strong> back on
            another device. Save it somewhere private.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="rounded-xl border bg-muted/50 p-3">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Nickname
            </p>
            <p className="mb-3 font-semibold">{nickname}</p>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Recovery key
            </p>
            <p className="select-all break-all rounded-lg bg-background p-2 font-mono text-[11px] leading-relaxed tracking-tight sm:text-xs">
              {formatReclaimKey(token)}
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Button variant="outline" className="flex-1" onClick={handleCopy}>
              {copied ? <Check className="mr-2 h-4 w-4" /> : <Copy className="mr-2 h-4 w-4" />}
              {copied ? "Copied" : "Copy key"}
            </Button>
            <Button className="flex-1" onClick={handleDownload}>
              <Download className="mr-2 h-4 w-4" />
              Download .txt
            </Button>
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
            <ShieldAlert className="mt-0.5 h-4 w-4 flex-shrink-0 text-destructive" />
            <p className="text-xs text-muted-foreground">
              Anyone with this key can sign in as you. Never share it in chat — Julia staff will
              never ask for it.
            </p>
          </div>

          {onContinue && (
            <Button className="w-full" size="lg" onClick={onContinue}>
              {continueLabel}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
