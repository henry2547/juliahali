import { Megaphone, Pin, X } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

interface PinnedAnnouncementProps {
  message: string;
  /** Present for moderator broadcasts; switches to the amber announcement style. */
  title?: string;
  /** Enables per-user session dismissal. */
  announcementId?: string;
  className?: string;
}

const dismissedKey = (id: string) => `julia-announcement-dismissed:${id}`;

export const PinnedAnnouncement = ({
  message,
  title,
  announcementId,
  className,
}: PinnedAnnouncementProps) => {
  const [dismissed, setDismissed] = useState(() => {
    if (!announcementId) return false;
    try {
      return sessionStorage.getItem(dismissedKey(announcementId)) === "1";
    } catch {
      return false;
    }
  });
  const [expanded, setExpanded] = useState(false);

  if (dismissed) return null;

  const isAnnouncement = Boolean(announcementId);

  const dismiss = () => {
    if (announcementId) {
      try {
        sessionStorage.setItem(dismissedKey(announcementId), "1");
      } catch {
        // ignore storage errors — the banner still hides for this view
      }
    }
    setDismissed(true);
  };

  return (
    <div
      className={cn(
        "flex items-start gap-2 border-b px-4 py-2.5 text-sm",
        isAnnouncement
          ? "border-amber-500/30 bg-amber-500/10 text-amber-200"
          : "bg-muted/30",
        className
      )}
    >
      {isAnnouncement ? (
        <Megaphone className="mt-0.5 h-4 w-4 flex-shrink-0" />
      ) : (
        <Pin className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 rotate-45 text-muted-foreground" />
      )}

      <div className="min-w-0 flex-1">
        {title && (
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-300/90">
            Moderator · {title}
          </p>
        )}
        <p
          className={cn(
            "whitespace-pre-line break-words text-sm",
            isAnnouncement ? "text-amber-100/90" : "text-muted-foreground",
            !expanded && "line-clamp-2"
          )}
        >
          {message}
        </p>
        {message.length > 110 && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className={cn(
              "mt-0.5 text-[11px] underline-offset-2 hover:underline",
              isAnnouncement ? "text-amber-300" : "text-primary"
            )}
          >
            {expanded ? "Show less" : "Read more"}
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss announcement"
        className={cn(
          "flex-shrink-0 rounded-full p-1 transition-colors",
          isAnnouncement
            ? "text-amber-300/80 hover:bg-amber-500/15 hover:text-amber-200"
            : "text-muted-foreground hover:text-foreground"
        )}
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};
