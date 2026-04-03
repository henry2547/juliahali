import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { X, Send, ShieldAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { ScrollArea } from "@/components/ui/scroll-area";

interface WhisperMessage {
  id: string;
  text: string;
  nickname: string;
  senderId: string;
  timestamp: string;
}

interface WhisperChatProps {
  otherNickname: string;
  currentUserId: string;
  messages: WhisperMessage[];
  onSend: (text: string) => void;
  onClose: () => void;
}

export const WhisperChat = ({
  otherNickname,
  currentUserId,
  messages,
  onSend,
  onClose,
}: WhisperChatProps) => {
  const [text, setText] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = () => {
    if (!text.trim()) return;
    onSend(text.trim());
    setText("");
  };

  return (
    <div className="fixed inset-0 z-50 bg-background/95 backdrop-blur-sm flex flex-col">
      {/* Header */}
      <div className="border-b p-4 flex items-center justify-between bg-card">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-primary" />
          <div>
            <h2 className="font-semibold text-sm">Whisper with {otherNickname}</h2>
            <p className="text-[10px] text-muted-foreground">
              🔒 Ephemeral — messages disappear when you close this chat
            </p>
          </div>
        </div>
        <Button variant="ghost" size="icon" onClick={onClose}>
          <X className="h-5 w-5" />
        </Button>
      </div>

      {/* Messages */}
      <ScrollArea className="flex-1 px-4">
        <div className="py-4 max-w-2xl mx-auto space-y-2">
          {messages.length === 0 && (
            <div className="text-center py-16 text-muted-foreground">
              <p className="text-sm">Start your private conversation</p>
              <p className="text-xs mt-1 opacity-60">Nothing is stored — it all vanishes when you close</p>
            </div>
          )}
          {messages.map((msg) => {
            const isOwn = msg.senderId === currentUserId;
            return (
              <div key={msg.id} className={cn("flex", isOwn ? "justify-end" : "justify-start")}>
                <div
                  className={cn(
                    "max-w-[80%] px-3 py-2 rounded-lg text-sm",
                    isOwn
                      ? "bg-primary text-primary-foreground rounded-br-none"
                      : "bg-muted rounded-bl-none"
                  )}
                >
                  {!isOwn && (
                    <p className="text-xs font-semibold text-primary mb-0.5">{msg.nickname}</p>
                  )}
                  <p className="break-words whitespace-pre-wrap">{msg.text}</p>
                  <p className="text-[10px] opacity-60 mt-0.5 text-right">
                    {new Date(msg.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </p>
                </div>
              </div>
            );
          })}
          <div ref={scrollRef} />
        </div>
      </ScrollArea>

      {/* Input */}
      <div className="border-t p-4 bg-card">
        <div className="flex gap-2 max-w-2xl mx-auto">
          <Input
            placeholder="Type a whisper..."
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") handleSend(); }}
            className="flex-1"
            autoFocus
          />
          <Button size="icon" onClick={handleSend} disabled={!text.trim()} className="bg-primary hover:bg-primary/90">
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
};
