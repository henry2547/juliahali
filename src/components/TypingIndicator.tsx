import { cn } from "@/lib/utils";

interface TypingIndicatorProps {
  typingUsers: { nickname: string; user_id: string }[];
}

export const TypingIndicator = ({ typingUsers }: TypingIndicatorProps) => {
  if (typingUsers.length === 0) return null;

  const text =
    typingUsers.length === 1
      ? `${typingUsers[0].nickname} is typing`
      : typingUsers.length === 2
      ? `${typingUsers[0].nickname} and ${typingUsers[1].nickname} are typing`
      : `${typingUsers[0].nickname} and ${typingUsers.length - 1} others are typing`;

  return (
    <div className="px-4 py-1.5 text-xs text-muted-foreground flex items-center gap-2">
      <div className="flex gap-0.5">
        <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground animate-bounce [animation-delay:0ms]" />
        <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground animate-bounce [animation-delay:150ms]" />
        <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground animate-bounce [animation-delay:300ms]" />
      </div>
      <span className="italic">{text}</span>
    </div>
  );
};
