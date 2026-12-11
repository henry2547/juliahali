import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCheck, Clock, Inbox, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export interface FeedbackRow {
  id: string;
  user_id: string | null;
  category: string;
  message: string;
  room_id: string | null;
  status: string;
  created_at: string;
}

interface FeedbackQueueProps {
  /** Reports how many items are still 'new', for the tab badge. */
  onCountChange?: (count: number) => void;
}

const CATEGORY_STYLE: Record<string, { label: string; className: string }> = {
  bug: { label: "Bug", className: "bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/30" },
  feature: {
    label: "Feature",
    className: "bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30",
  },
  safety: {
    label: "Safety",
    className: "bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30",
  },
  general: {
    label: "General",
    className: "bg-muted text-muted-foreground border-border/60",
  },
};

const STATUS_STYLE: Record<string, string> = {
  new: "bg-primary/15 text-primary border-primary/30",
  reviewed: "bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30",
  resolved: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30",
};

const FILTERS = ["all", "bug", "feature", "safety", "general"] as const;
type Filter = (typeof FILTERS)[number];

export const FeedbackQueue = ({ onCountChange }: FeedbackQueueProps) => {
  const [items, setItems] = useState<FeedbackRow[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error: loadError } = await supabase
      .from("feedback")
      .select("id, user_id, category, message, room_id, status, created_at")
      .order("created_at", { ascending: false })
      .limit(200);

    if (loadError) {
      setError(loadError.message);
      setItems([]);
    } else {
      setError(null);
      setItems((data ?? []) as FeedbackRow[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
    const channel = supabase
      .channel("feedback-queue")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "feedback" },
        () => void load()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [load]);

  const newCount = useMemo(() => items.filter((i) => i.status === "new").length, [items]);

  useEffect(() => {
    onCountChange?.(newCount);
  }, [newCount, onCountChange]);

  const setStatus = async (id: string, status: "reviewed" | "resolved") => {
    const previous = items;
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, status } : item)));
    const { error: updateError } = await supabase.from("feedback").update({ status }).eq("id", id);
    if (updateError) {
      setItems(previous);
      toast.error("Could not update that feedback item");
    }
  };

  const visible = filter === "all" ? items : items.filter((i) => i.category === filter);

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading feedback…
      </div>
    );
  }

  if (error) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-sm text-muted-foreground">
          The feedback queue isn't set up yet. Apply the
          <code className="mx-1 rounded bg-muted px-1 py-0.5 text-[11px]">
            feedback_and_announcements
          </code>
          migration to start receiving feedback.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {FILTERS.map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setFilter(value)}
            className={cn(
              "rounded-full border px-3 py-1 text-[11px] font-medium capitalize transition-colors",
              filter === value
                ? "border-primary/40 bg-primary/10 text-primary"
                : "border-border/60 bg-background/60 text-muted-foreground hover:bg-muted"
            )}
          >
            {value === "all" ? "All" : CATEGORY_STYLE[value]?.label ?? value}
            <span className="ml-1 opacity-60">
              {value === "all" ? items.length : items.filter((i) => i.category === value).length}
            </span>
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-12 text-center text-sm text-muted-foreground">
            <Inbox className="h-8 w-8 opacity-40" />
            No feedback in this category yet.
          </CardContent>
        </Card>
      ) : (
        visible.map((item) => {
          const category = CATEGORY_STYLE[item.category] ?? CATEGORY_STYLE.general;
          return (
            <Card key={item.id} className="transition-shadow hover:shadow-md">
              <CardContent className="space-y-2 p-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Badge variant="outline" className={cn("text-[10px]", category.className)}>
                    {category.label}
                  </Badge>
                  <Badge variant="outline" className={cn("text-[10px] capitalize", STATUS_STYLE[item.status])}>
                    {item.status}
                  </Badge>
                  <span className="ml-auto flex items-center gap-1 text-[10px] text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    {new Date(item.created_at).toLocaleString()}
                  </span>
                </div>
                <p className="whitespace-pre-line break-words text-sm">{item.message}</p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px]"
                    disabled={item.status === "reviewed"}
                    onClick={() => void setStatus(item.id, "reviewed")}
                  >
                    Mark reviewed
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px]"
                    disabled={item.status === "resolved"}
                    onClick={() => void setStatus(item.id, "resolved")}
                  >
                    <CheckCheck className="mr-1 h-3 w-3" />
                    Resolve
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })
      )}
    </div>
  );
};
