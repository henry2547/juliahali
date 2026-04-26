import { ArrowDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ScrollToBottomProps {
  visible: boolean;
  onClick: () => void;
  unreadCount?: number;
}

export const ScrollToBottom = ({ visible, onClick, unreadCount = 0 }: ScrollToBottomProps) => {
  const label =
    unreadCount > 0
      ? `${unreadCount > 99 ? "99+" : unreadCount} new`
      : "Jump to latest";
  return (
    <div
      className={cn(
        "absolute bottom-4 right-4 z-40 transition-all duration-300",
        visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4 pointer-events-none"
      )}
    >
      <Button
        onClick={onClick}
        size="sm"
        variant="secondary"
        className="relative h-10 rounded-full pl-3 pr-4 shadow-lg border bg-card/95 backdrop-blur-sm hover:bg-card gap-1.5"
        aria-label={unreadCount > 0 ? `${unreadCount} new messages, jump to latest` : "Jump to latest"}
      >
        <ArrowDown className="h-4 w-4" />
        <span className="text-xs font-medium">{label}</span>
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1.5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center shadow-md ring-2 ring-background animate-in zoom-in">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </Button>
    </div>
  );
};
