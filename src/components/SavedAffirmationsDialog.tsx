import { useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Heart, Share2, Trash2, CalendarDays, X } from "lucide-react";
import {
  loadSavedAffirmations,
  removeSavedAffirmation,
  formatDateLong,
  type SavedAffirmation,
} from "@/utils/affirmationStorage";
import { downloadAffirmationPng } from "@/utils/affirmationImage";
import { toast } from "sonner";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const SavedAffirmationsDialog = ({ open, onOpenChange }: Props) => {
  const [items, setItems] = useState<SavedAffirmation[]>([]);
  const [from, setFrom] = useState<string>("");
  const [to, setTo] = useState<string>("");

  useEffect(() => {
    if (open) setItems(loadSavedAffirmations());
  }, [open]);

  const filtered = useMemo(() => {
    return items
      .filter((a) => {
        if (from && a.date < from) return false;
        if (to && a.date > to) return false;
        return true;
      })
      .sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [items, from, to]);

  const handleDelete = (a: SavedAffirmation) => {
    const next = removeSavedAffirmation(a.text, a.date);
    setItems(next);
    toast.success("Removed from saved");
  };

  const handleShare = (a: SavedAffirmation) => {
    downloadAffirmationPng({
      text: a.text,
      date: formatDateLong(a.date),
      author: "Julia Officials",
    });
    toast.success("Affirmation image downloaded");
  };

  const clearFilters = () => {
    setFrom("");
    setTo("");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Heart className="h-5 w-5 text-red-500 fill-red-500" />
            Saved Affirmations
          </DialogTitle>
          <DialogDescription>
            Your collection of saved daily affirmations. Filter by date and share as an image.
          </DialogDescription>
        </DialogHeader>

        {/* Date filters */}
        <div className="grid grid-cols-2 gap-3 pt-2">
          <div className="space-y-1">
            <Label htmlFor="from" className="text-xs flex items-center gap-1">
              <CalendarDays className="h-3 w-3" /> From
            </Label>
            <Input
              id="from"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              max={to || undefined}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="to" className="text-xs flex items-center gap-1">
              <CalendarDays className="h-3 w-3" /> To
            </Label>
            <Input
              id="to"
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              min={from || undefined}
            />
          </div>
        </div>

        {(from || to) && (
          <div className="flex items-center justify-between text-xs text-muted-foreground -mt-1">
            <span>
              {filtered.length} of {items.length} shown
            </span>
            <button
              onClick={clearFilters}
              className="inline-flex items-center gap-1 hover:text-foreground"
            >
              <X className="h-3 w-3" /> Clear filters
            </button>
          </div>
        )}

        <ScrollArea className="max-h-[50vh] pr-2">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              {items.length === 0
                ? "No saved affirmations yet. Tap the heart on your daily affirmation to save it."
                : "No affirmations match the selected dates."}
            </div>
          ) : (
            <ul className="space-y-3">
              {filtered.map((a) => (
                <li
                  key={`${a.date}-${a.savedAt}`}
                  className="rounded-lg border bg-card p-3 space-y-2"
                >
                  <p className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                    {formatDateLong(a.date)}
                  </p>
                  <p className="text-sm leading-relaxed text-foreground">
                    "{a.text}"
                  </p>
                  <div className="flex items-center justify-end gap-1 pt-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 gap-1.5"
                      onClick={() => handleShare(a)}
                    >
                      <Share2 className="h-4 w-4" />
                      Share
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 gap-1.5 text-destructive hover:text-destructive"
                      onClick={() => handleDelete(a)}
                    >
                      <Trash2 className="h-4 w-4" />
                      Remove
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
};
