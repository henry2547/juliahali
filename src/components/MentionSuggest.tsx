import { cn } from "@/lib/utils";

interface MentionSuggestProps {
  suggestions: string[];
  onSelect: (nickname: string) => void;
  visible: boolean;
}

export const MentionSuggest = ({ suggestions, onSelect, visible }: MentionSuggestProps) => {
  if (!visible || suggestions.length === 0) return null;

  return (
    <div className="absolute bottom-full left-0 right-0 mb-1 mx-4 max-w-4xl lg:mx-auto">
      <div className="bg-popover border rounded-lg shadow-lg max-h-40 overflow-y-auto">
        {suggestions.map((nickname) => (
          <button
            key={nickname}
            onClick={() => onSelect(nickname)}
            className={cn(
              "w-full text-left px-3 py-2 text-sm hover:bg-accent hover:text-accent-foreground",
              "transition-colors first:rounded-t-lg last:rounded-b-lg"
            )}
          >
            @{nickname}
          </button>
        ))}
      </div>
    </div>
  );
};
