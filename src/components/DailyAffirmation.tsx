import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Heart, Sparkles, Share2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { saveAffirmation } from "@/utils/affirmationStorage";
import { downloadAffirmationPng } from "@/utils/affirmationImage";
import { toast } from "sonner";

const AFFIRMATIONS = [
  "You are worthy of love and kindness — especially from yourself.",
  "Your feelings are valid, and it's okay to feel them fully.",
  "You have survived every difficult day so far, and that is powerful.",
  "Small steps still move you forward. Be proud of your progress.",
  "You don't have to have it all figured out. Healing isn't linear.",
  "The world is better because you are in it.",
  "It's okay to rest. You don't have to earn your worth.",
  "You deserve relationships that feel safe and gentle.",
  "Your story matters, and someone out there needs to hear it.",
  "Today is a new page. You get to write something beautiful.",
  "Asking for help is a sign of strength, not weakness.",
  "You are not your past. You are the person you're becoming.",
  "There is hope, even when your brain tells you there isn't.",
  "You are allowed to set boundaries without guilt.",
  "Someone right now is grateful you exist.",
  "Tough times don't last, but tough people do.",
  "You are doing better than you think you are.",
  "Be gentle with yourself — you're doing the best you can.",
  "You are not alone in this. There are people who care.",
  "Every sunrise is a reminder that new beginnings are always possible.",
];

const STORAGE_KEY = "julia-hali-affirmation-date";

const getTodayKey = () => new Date().toISOString().slice(0, 10);

const getDailyAffirmation = (): string => {
  // Use the date as a seed for consistent daily selection
  const today = getTodayKey();
  let hash = 0;
  for (let i = 0; i < today.length; i++) {
    hash = (hash << 5) - hash + today.charCodeAt(i);
    hash |= 0;
  }
  return AFFIRMATIONS[Math.abs(hash) % AFFIRMATIONS.length];
};

export const DailyAffirmation = ({ senderUsername }: { senderUsername?: string }) => {
  const [open, setOpen] = useState(false);
  const [hearted, setHearted] = useState(false);
  const affirmation = getDailyAffirmation();

  useEffect(() => {
    const lastShown = localStorage.getItem(STORAGE_KEY);
    const today = getTodayKey();
    if (lastShown !== today) {
      // Small delay so it feels natural after page load
      const timer = setTimeout(() => setOpen(true), 1200);
      return () => clearTimeout(timer);
    }
  }, []);

  const handleClose = () => {
    localStorage.setItem(STORAGE_KEY, getTodayKey());
    setOpen(false);
  };

  const handleHeart = () => {
    setHearted(true);
    saveAffirmation(affirmation, getTodayKey());
    toast.success("Saved to your affirmations");
  };

  const handleShare = () => {
    downloadAffirmationPng({
      text: affirmation,
      date: new Date().toLocaleDateString("en-US", { month: "long", day: "numeric" }),
      author: senderUsername || "Julia Officials",
    });
    toast.success("Affirmation image downloaded");
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) handleClose(); }}>
      <DialogContent className="max-w-sm text-center border-primary/20 bg-gradient-to-b from-card to-background">
        <DialogTitle className="sr-only">Daily Affirmation</DialogTitle>
        <div className="flex flex-col items-center gap-4 py-4">
          <Sparkles className="h-8 w-8 text-primary animate-pulse" />
          <p className="text-xs uppercase tracking-widest text-muted-foreground font-semibold">
            Today's Affirmation
          </p>
          <p className="text-[11px] font-mono tracking-wider text-muted-foreground">
            {new Date().toLocaleDateString("en-US", { month: "long", day: "numeric" })}
          </p>
          <p className="text-lg font-medium leading-relaxed text-foreground px-2">
            "{affirmation}"
          </p>
          <p className="text-xs italic text-muted-foreground -mt-1">
            — By {senderUsername || "Julia Officials"}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 mt-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleHeart}
              className={cn(
                "gap-2 transition-colors",
                hearted && "text-red-500"
              )}
            >
              <Heart className={cn("h-5 w-5", hearted && "fill-red-500")} />
              {hearted ? "Saved" : "Save"}
            </Button>
            <Button variant="ghost" size="sm" onClick={handleShare} className="gap-2">
              <Share2 className="h-5 w-5" />
              Share
            </Button>
            <Button variant="outline" size="sm" onClick={handleClose}>
              Continue
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
