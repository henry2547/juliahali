import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

interface Reaction {
  id: string;
  emoji: string;
  user_id: string;
}

interface MessageReactionsProps {
  messageId: string;
  isOwn: boolean;
  refreshKey?: number;
}

export const MessageReactions = ({ messageId, isOwn, refreshKey }: MessageReactionsProps) => {
  const [reactions, setReactions] = useState<Reaction[]>([]);

  // Don't load reactions for temp messages
  const isValidUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(messageId);

  useEffect(() => {
    if (!isValidUuid) return;
    
    loadReactions();

    const channel = supabase
      .channel(`reactions-${messageId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "message_reactions",
          filter: `message_id=eq.${messageId}`,
        },
        () => {
          loadReactions();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [messageId]);

  useEffect(() => {
    if (refreshKey !== undefined && isValidUuid) {
      loadReactions();
    }
  }, [refreshKey]);

  const loadReactions = async () => {
    const { data, error } = await supabase
      .from("message_reactions")
      .select("*")
      .eq("message_id", messageId);

    if (error) {
      console.error("Error loading reactions:", error);
      return;
    }

    if (data) {
      setReactions(data);
    }
  };

  if (reactions.length === 0) return null;

  // Group reactions by emoji
  const groupedReactions = reactions.reduce((acc, reaction) => {
    acc[reaction.emoji] = (acc[reaction.emoji] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  return (
    <div className={`flex flex-wrap gap-1 mt-1.5 ${isOwn ? "justify-end" : "justify-start"}`}>
      {Object.entries(groupedReactions).map(([emoji, count]) => (
        <div
          key={emoji}
          className="flex items-center gap-1 rounded-full border border-border/50 bg-muted/60 px-2 py-0.5 text-xs backdrop-blur-sm dark:border-white/10 dark:bg-white/[0.06]"
        >
          <span className="text-sm leading-5">{emoji}</span>
          <span className="font-medium text-muted-foreground">{count}</span>
        </div>
      ))}
    </div>
  );
};