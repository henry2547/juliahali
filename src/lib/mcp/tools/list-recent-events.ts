import { createClient } from "@supabase/supabase-js";
import { defineTool, type ToolContext } from "@lovable.dev/mcp-js";
import { z } from "zod";

function supabaseForUser(ctx: ToolContext) {
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    global: { headers: { Authorization: `Bearer ${ctx.getToken()}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Polling-style "streaming" endpoint for agents. Callers pass the highest
 * `cursor` (ISO timestamp) they've seen, and get every new message, reply,
 * and reaction change since then. Poll on an interval to stream events.
 */
export default defineTool({
  name: "list_recent_events",
  title: "List recent chat events",
  description:
    "Stream new messages, replies, and reaction changes to agents. Pass the ISO `since` cursor from the previous call to page forward; a fresh call returns the last 30 seconds. Returns the next cursor to poll with.",
  inputSchema: {
    since: z
      .string()
      .datetime()
      .optional()
      .describe("ISO timestamp cursor. Only events strictly after this are returned."),
    room_id: z
      .string()
      .uuid()
      .optional()
      .describe("Optional room filter."),
    limit: z
      .number()
      .int()
      .min(1)
      .max(200)
      .optional()
      .describe("Max events per kind (default 50)."),
  },
  annotations: { readOnlyHint: true, idempotentHint: false, openWorldHint: false },
  handler: async ({ since, room_id, limit }, ctx) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    const supabase = supabaseForUser(ctx);
    const cursor = since ?? new Date(Date.now() - 30_000).toISOString();
    const max = limit ?? 50;

    let msgs = supabase
      .from("messages")
      .select("id, room_id, user_id, nickname, text, created_at, edited_at, reply_to, is_deleted")
      .gt("created_at", cursor)
      .order("created_at", { ascending: true })
      .limit(max);
    if (room_id) msgs = msgs.eq("room_id", room_id);

    const reactions = supabase
      .from("message_reactions")
      .select("id, message_id, user_id, emoji, created_at")
      .gt("created_at", cursor)
      .order("created_at", { ascending: true })
      .limit(max);

    const [{ data: mData, error: mErr }, { data: rData, error: rErr }] = await Promise.all([
      msgs,
      reactions,
    ]);
    if (mErr || rErr) {
      return {
        content: [{ type: "text", text: (mErr ?? rErr)?.message ?? "unknown error" }],
        isError: true,
      };
    }

    const messages = (mData ?? []).map((m) => ({
      ...m,
      is_reply: !!m.reply_to,
    }));
    const reactionEvents = rData ?? [];
    const latest = [
      ...messages.map((m) => m.created_at),
      ...reactionEvents.map((r) => r.created_at),
    ].sort();
    const nextCursor = latest.length ? latest[latest.length - 1] : cursor;

    return {
      content: [
        {
          type: "text",
          text: `Since ${cursor}: ${messages.length} message(s), ${reactionEvents.length} reaction event(s). Next cursor: ${nextCursor}`,
        },
      ],
      structuredContent: {
        cursor: nextCursor,
        messages,
        reactions: reactionEvents,
      },
    };
  },
});
