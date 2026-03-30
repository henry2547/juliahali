import { Pin, X } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

interface PinnedAnnouncementProps {
  message: string;
  className?: string;
}

export const PinnedAnnouncement = ({ message, className }: PinnedAnnouncementProps) => {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  return (
    <div className={cn("border-b px-4 py-2.5 flex items-center gap-2 text-sm bg-muted/30", className)}>
      <Pin className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0 rotate-45" />
      <p className="flex-1 text-muted-foreground truncate">{message}</p>
      <button
        onClick={() => setDismissed(true)}
        className="text-muted-foreground hover:text-foreground flex-shrink-0"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};
