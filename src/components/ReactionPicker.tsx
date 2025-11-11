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
        "flex gap-1 p-2 bg-card rounded-full shadow-lg border animate-scale-in",
        className
      )}
    >
      {REACTIONS.map((emoji) => (
        <Button
          key={emoji}
          variant="ghost"
          size="sm"
          className="h-10 w-10 p-0 hover:scale-125 transition-transform text-xl"
          onClick={() => onReactionSelect(emoji)}
        >
          {emoji}
        </Button>
      ))}
    </div>
  );
};