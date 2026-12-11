import { ShieldCheck, Lock } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { SafetyNumber } from "@/utils/e2ee";

interface SafetyNumberDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  nickname: string;
  safetyNumber: SafetyNumber | null;
}

/**
 * Safety numbers let two people confirm — out of band — that no one sits
 * between them. Both sides derive the same code from both public keys.
 */
export const SafetyNumberDialog = ({
  open,
  onOpenChange,
  nickname,
  safetyNumber,
}: SafetyNumberDialogProps) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-w-sm border-white/10 bg-[#111827]/95 backdrop-blur-xl">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2 text-base">
          <ShieldCheck className="h-5 w-5 text-emerald-400" />
          Verify {nickname}
        </DialogTitle>
        <DialogDescription className="text-xs leading-relaxed">
          Compare this with {nickname} in person or over a call you trust. If it
          matches on both devices, this Whisper is private.
        </DialogDescription>
      </DialogHeader>

      {safetyNumber ? (
        <div className="space-y-4 py-2">
          <div className="flex justify-center gap-2 text-3xl" aria-label="Emoji fingerprint">
            {safetyNumber.emojis.map((emoji, index) => (
              <span key={`${emoji}-${index}`} className="select-none">
                {emoji}
              </span>
            ))}
          </div>
          <div className="rounded-2xl border border-emerald-400/20 bg-emerald-400/5 px-4 py-3 text-center">
            <p className="font-mono text-2xl font-semibold tracking-[0.35em] text-emerald-300">
              {safetyNumber.code}
            </p>
            <p className="mt-1 text-[10px] uppercase tracking-widest text-emerald-400/70">
              Safety number
            </p>
          </div>
          <p className="flex items-start gap-2 text-[11px] leading-relaxed text-muted-foreground">
            <Lock className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-emerald-400" />
            Derived from both public keys with SHA-256. It changes whenever a new
            Whisper session starts.
          </p>
        </div>
      ) : (
        <p className="py-6 text-center text-sm text-muted-foreground">
          Waiting for {nickname} to join the encrypted channel…
        </p>
      )}
    </DialogContent>
  </Dialog>
);
