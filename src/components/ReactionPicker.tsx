import { cn } from "@/lib/utils";

interface ReactionPickerProps {
  onReactionSelect: (emoji: string) => void;
  className?: string;
}

const REACTIONS = ["❤️", "😂", "🔥", "👀", "🙏"];

export const ReactionPicker = ({ onReactionSelect, className }: ReactionPickerProps) => {
  return (
    <div
      className={cn(
        "flex items-center gap-0.5 rounded-full border border-border/60 bg-popover p-1.5 shadow-xl animate-scale-in dark:border-white/10 dark:bg-[#181c22]",
        className
      )}
    >
      {REACTIONS.map((emoji) => (
        <button
          key={emoji}
          type="button"
          aria-label={`React with ${emoji}`}
          onClick={() => onReactionSelect(emoji)}
          className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-lg transition-transform hover:scale-110 active:scale-95"
        >
          {emoji}
        </button>
      ))}
    </div>
  );
};
