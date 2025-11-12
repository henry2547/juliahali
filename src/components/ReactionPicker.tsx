import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ReactionPickerProps {
  onReactionSelect: (emoji: string) => void;
  className?: string;
}

const REACTIONS = ["❤️", "😂", "😮", "😢", "🙏", "👍"];

export const ReactionPicker = ({ onReactionSelect, className }: ReactionPickerProps) => {
  return (
    <div
      className={cn(
        "flex gap-0.5 p-1.5 bg-card rounded-full shadow-xl border animate-scale-in whitespace-nowrap max-w-[92vw]",
        className
      )}
    >
      {REACTIONS.map((emoji) => (
        <Button
          key={emoji}
          variant="ghost"
          size="sm"
          className="h-9 w-9 min-w-[2.25rem] p-0 hover:scale-110 transition-transform text-lg flex-shrink-0"
          onClick={() => onReactionSelect(emoji)}
        >
          {emoji}
        </Button>
      ))}
    </div>
  );
};