import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { MessageSquareDashed, Check, X, MessageCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { ScrollArea } from "@/components/ui/scroll-area";

interface DmRequest {
  id: string;
  sender_id: string;
  receiver_id: string;
  sender_nickname: string;
  receiver_nickname: string;
  status: string;
  created_at: string;
}

interface WhisperInboxProps {
  pendingRequests: DmRequest[];
  outgoingPending?: DmRequest[];
  acceptedChats: DmRequest[];
  currentUserId: string;
  onAccept: (id: string) => void;
  onReject: (id: string) => void;
  onOpenChat: (request: DmRequest) => void;
}

export const WhisperInbox = ({
  pendingRequests,
  outgoingPending = [],
  acceptedChats,
  currentUserId,
  onAccept,
  onReject,
  onOpenChat,
}: WhisperInboxProps) => {
  const totalBadge = pendingRequests.length;
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" title="Whisper DMs">
          <MessageSquareDashed className="h-5 w-5" />
          {totalBadge > 0 && (
            <Badge className="absolute -top-1 -right-1 h-4 w-4 p-0 flex items-center justify-center text-[10px] bg-destructive text-destructive-foreground">
              {totalBadge}
            </Badge>
          )}
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-[88vw] sm:w-80">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <MessageSquareDashed className="h-5 w-5 text-primary" />
            Whispers
          </SheetTitle>
        </SheetHeader>

        <ScrollArea className="mt-4 h-[calc(100vh-8rem)]">
          {/* Pending requests */}
          {pendingRequests.length > 0 && (
            <div className="mb-6">
              <p className="text-xs font-semibold text-muted-foreground mb-2 uppercase tracking-wide">
                Pending Requests
              </p>
              <div className="space-y-2">
                {pendingRequests.map((req) => (
                  <div key={req.id} className="flex items-center justify-between bg-muted/50 rounded-lg p-3 border">
                    <div>
                      <p className="text-sm font-medium">{req.sender_nickname}</p>
                      <p className="text-[10px] text-muted-foreground">wants to whisper</p>
                    </div>
                    <div className="flex gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-green-500 hover:bg-green-500/10"
                        onClick={() => {
                          onAccept(req.id);
                          setOpen(false);
                        }}
                      >
                        <Check className="h-4 w-4" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive hover:bg-destructive/10" onClick={() => onReject(req.id)}>
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Sent requests waiting for acceptance */}
          {outgoingPending.length > 0 && (
            <div className="mb-6">
              <p className="text-xs font-semibold text-muted-foreground mb-2 uppercase tracking-wide">
                Waiting for a reply
              </p>
              <div className="space-y-2">
                {outgoingPending.map((req) => (
                  <div key={req.id} className="flex items-center justify-between rounded-lg border bg-muted/50 p-3">
                    <div>
                      <p className="text-sm font-medium">{req.receiver_nickname}</p>
                      <p className="text-[10px] text-muted-foreground">Whisper request sent</p>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs text-destructive hover:bg-destructive/10"
                      onClick={() => onReject(req.id)}
                    >
                      Cancel
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Active chats */}
          {acceptedChats.length > 0 && (
            <div className="mb-6">
              <p className="text-xs font-semibold text-muted-foreground mb-2 uppercase tracking-wide">
                Active Whispers
              </p>
              <div className="space-y-2">
                {acceptedChats.map((req) => {
                  const otherNickname = req.sender_id === currentUserId ? req.receiver_nickname : req.sender_nickname;
                  return (
                    <button
                      key={req.id}
                      className="flex items-center gap-3 w-full bg-muted/50 rounded-lg p-3 border hover:bg-muted transition-colors text-left"
                      onClick={() => {
                        onOpenChat(req);
                        setOpen(false);
                      }}
                    >
                      <MessageCircle className="h-4 w-4 text-primary flex-shrink-0" />
                      <div>
                        <p className="text-sm font-medium">{otherNickname}</p>
                        <p className="text-[10px] text-muted-foreground">Tap to open whisper</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {pendingRequests.length === 0 && acceptedChats.length === 0 && outgoingPending.length === 0 && (
            <div className="text-center py-12 text-muted-foreground">
              <MessageSquareDashed className="h-10 w-10 mx-auto mb-3 opacity-30" />
              <p className="text-sm">No whispers yet</p>
              <p className="text-xs mt-1">Tap a username in chat to send a whisper request</p>
            </div>
          )}
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
};
