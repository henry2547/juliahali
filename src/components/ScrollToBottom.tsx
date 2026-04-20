import { ArrowDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ScrollToBottomProps {
  visible: boolean;
  onClick: () => void;
  unreadCount?: number;
}

export const ScrollToBottom = ({ visible, onClick, unreadCount = 0 }: ScrollToBottomProps) => {
  return (
    <div
      className={cn(
        "absolute bottom-4 right-4 z-40 transition-all duration-300",
        visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4 pointer-events-none"
      )}
    >
      <Button
        size="icon"
        variant="secondary"
        onClick={onClick}
        className="relative h-11 w-11 rounded-full shadow-lg border bg-card/90 backdrop-blur-sm hover:bg-card"
        aria-label={unreadCount > 0 ? `${unreadCount} new messages` : "Scroll to bottom"}
      >
        <ArrowDown className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1.5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center shadow-md ring-2 ring-background animate-in zoom-in">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </Button>
    </div>
  );
};
