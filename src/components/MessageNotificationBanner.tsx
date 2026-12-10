import { useNavigate } from "react-router-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface MessageNotification {
  messageId: string;
  roomId: string;
  roomName: string;
  roomEmoji: string;
  nickname: string;
  text: string;
}

interface MessageNotificationBannerProps {
  notification: MessageNotification;
  onDismiss: () => void;
}

/**
 * WhatsApp-style banner shown at the top of the screen when someone sends a
 * message in another room. Clicking it opens that room.
 */
export const MessageNotificationBanner = ({
  notification,
  onDismiss,
}: MessageNotificationBannerProps) => {
  const navigate = useNavigate();

  const openRoom = () => {
    onDismiss();
    navigate(`/room/${notification.roomId}`);
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[95] flex justify-center px-3 pt-3 sm:pt-4">
      <div
        role="button"
        tabIndex={0}
        onClick={openRoom}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openRoom();
          }
        }}
        aria-label={`New message in ${notification.roomName} from ${notification.nickname}. Open room.`}
        className={cn(
          "pointer-events-auto w-full max-w-md cursor-pointer rounded-xl border border-border/70 bg-card/95 p-3 shadow-xl backdrop-blur-md",
          "animate-in fade-in slide-in-from-top-2 duration-200"
        )}
      >
        <div className="flex items-start gap-3">
          <span className="mt-0.5 text-2xl leading-none" aria-hidden="true">
            {notification.roomEmoji}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-xs">
              <span className="truncate font-semibold text-foreground">{notification.nickname}</span>
              <span className="text-muted-foreground" aria-hidden="true">·</span>
              <span className="truncate text-muted-foreground">{notification.roomName}</span>
              <span className="ml-auto shrink-0 text-[10px] text-muted-foreground">now</span>
            </div>
            <p className="mt-0.5 line-clamp-2 break-words text-sm text-foreground">{notification.text}</p>
          </div>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={(event) => {
              event.stopPropagation();
              onDismiss();
            }}
            className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
