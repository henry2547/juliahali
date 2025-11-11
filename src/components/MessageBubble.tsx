import { useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { MoreVertical, Reply, Trash2, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface Message {
  id: string;
  text: string;
  nickname: string;
  user_id: string;
  created_at: string;
  reply_to: string | null;
  edited_at: string | null;
  is_deleted: boolean;
}

interface MessageBubbleProps {
  message: Message;
  isOwn: boolean;
  onReply: () => void;
  onDelete: (messageId: string) => void;
}

export const MessageBubble = ({ message, isOwn, onReply, onDelete }: MessageBubbleProps) => {
  const [showActions, setShowActions] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(message.text);
    toast.success("Message copied");
  };

  const formattedTime = formatDistanceToNow(new Date(message.created_at), { addSuffix: true });

  return (
    <div
      className={cn(
        "group flex gap-2 items-start animate-fade-in",
        isOwn ? "flex-row-reverse" : "flex-row"
      )}
      onMouseEnter={() => setShowActions(true)}
      onMouseLeave={() => setShowActions(false)}
    >
      <div
        className={cn(
          "max-w-[75%] rounded-2xl p-3 shadow-sm transition-all",
          isOwn
            ? "bg-chat-bubble-sent text-chat-bubble-sent-foreground"
            : "bg-chat-bubble-received text-chat-bubble-received-foreground"
        )}
      >
        <div className="flex items-center gap-2 mb-1">
          <span className="text-xs font-semibold">{message.nickname}</span>
          <span className="text-[10px] opacity-70">{formattedTime}</span>
        </div>
        
        {message.reply_to && (
          <div className="bg-chat-bubble-reply rounded-lg p-2 mb-2 text-xs opacity-80">
            Replying to a message
          </div>
        )}
        
        <p className="text-sm break-words whitespace-pre-wrap">{message.text}</p>
        
        {message.edited_at && (
          <span className="text-[10px] opacity-70 italic">edited</span>
        )}
      </div>

      {showActions && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity"
            >
              <MoreVertical className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align={isOwn ? "end" : "start"}>
            <DropdownMenuItem onClick={onReply}>
              <Reply className="h-4 w-4 mr-2" />
              Reply
            </DropdownMenuItem>
            <DropdownMenuItem onClick={handleCopy}>
              <Copy className="h-4 w-4 mr-2" />
              Copy
            </DropdownMenuItem>
            {isOwn && (
              <DropdownMenuItem
                onClick={() => onDelete(message.id)}
                className="text-destructive"
              >
                <Trash2 className="h-4 w-4 mr-2" />
                Delete
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
};