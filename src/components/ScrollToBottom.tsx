import { ArrowDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ScrollToBottomProps {
  visible: boolean;
  onClick: () => void;
}

export const ScrollToBottom = ({ visible, onClick }: ScrollToBottomProps) => {
  return (
    <Button
      size="icon"
      variant="secondary"
      onClick={onClick}
      className={cn(
        "absolute bottom-4 right-4 z-40 h-10 w-10 rounded-full shadow-lg border transition-all duration-300",
        "bg-card/90 backdrop-blur-sm hover:bg-card",
        visible
          ? "opacity-100 translate-y-0"
          : "opacity-0 translate-y-4 pointer-events-none"
      )}
      aria-label="Scroll to bottom"
    >
      <ArrowDown className="h-5 w-5" />
    </Button>
  );
};
