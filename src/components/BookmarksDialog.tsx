import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Bookmark, Trash2 } from "lucide-react";
import { getBookmarks, removeBookmark, syncBookmarksFromServer, type Bookmark as BookmarkT } from "@/utils/bookmarks";
import { formatMessageTime } from "@/utils/dateUtils";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

export const BookmarksDialog = ({ open, onOpenChange }: Props) => {
  const [items, setItems] = useState<BookmarkT[]>([]);

  useEffect(() => {
    if (!open) return;
    setItems(getBookmarks());
    // Refresh from server in case another device added something.
    void syncBookmarksFromServer().then((merged) => setItems(merged));
  }, [open]);

  const handleRemove = (id: string) => {
    removeBookmark(id);
    setItems(getBookmarks());
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Bookmark className="h-5 w-5 text-primary" />
            Saved Messages
          </DialogTitle>
          <DialogDescription>
            Stored only on this device. Cleared on Quick Exit.
          </DialogDescription>
        </DialogHeader>

        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground py-8 text-center">
            No bookmarks yet. Long-press a message and tap the bookmark icon to save it.
          </p>
        ) : (
          <div className="max-h-96 overflow-y-auto space-y-2">
            {items.map((b) => (
              <div key={b.id} className="rounded-lg border bg-muted/40 p-3 text-sm">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-semibold text-primary text-xs">{b.nickname}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    onClick={() => handleRemove(b.id)}
                    title="Remove bookmark"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
                <p className="break-words whitespace-pre-wrap leading-5">{b.text}</p>
                <p className="text-[10px] text-muted-foreground mt-1">
                  {b.roomName ? `${b.roomName} · ` : ""}
                  {formatMessageTime(new Date(b.savedAt))}
                </p>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
