import { createClient } from "@supabase/supabase-js";
import { defineTool, type ToolContext } from "@lovable.dev/mcp-js";
import { z } from "zod";

function supabaseForUser(ctx: ToolContext) {
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    global: { headers: { Authorization: `Bearer ${ctx.getToken()}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export default defineTool({
  name: "send_message",
  title: "Send a message",
  description:
    "Post a message to a Julia chat room as the signed-in user. Uses the user's current nickname on file.",
  inputSchema: {
    room_id: z.string().uuid().describe("The room id to post into."),
    text: z.string().trim().min(1).max(2000).describe("Message text."),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  handler: async ({ room_id, text }, ctx) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    const supabase = supabaseForUser(ctx);
    const userId = ctx.getUserId();

    const { data: profile, error: pErr } = await supabase
      .from("users")
      .select("id, nickname, is_deleted")
      .eq("auth_uid", userId)
      .maybeSingle();
    if (pErr || !profile) {
      return {
        content: [{ type: "text", text: "No Julia profile found for this account." }],
        isError: true,
      };
    }
    if (profile.is_deleted) {
      return { content: [{ type: "text", text: "Account restricted." }], isError: true };
    }

    const { data, error } = await supabase
      .from("messages")
      .insert({
        room_id,
        text,
        nickname: profile.nickname,
        user_id: profile.id,
      })
      .select(
        "id, room_id, user_id, nickname, text, created_at, edited_at, expires_at, reply_to, is_deleted, report_count"
      )
      .single();
    if (error) {
      return { content: [{ type: "text", text: error.message }], isError: true };
    }

    const message = {
      message_id: data.id,
      room_id: data.room_id,
      user_id: data.user_id,
      nickname: data.nickname,
      text: data.text,
      created_at: data.created_at,
      edited_at: data.edited_at,
      expires_at: data.expires_at,
      reply_to: data.reply_to,
      is_deleted: data.is_deleted,
      report_count: data.report_count ?? 0,
      reactions: [] as Array<{ emoji: string; count: number; mine: boolean }>,
      delivery: {
        status: "sent" as const,
        sent_at: data.created_at,
      },
    };

    return {
      content: [
        {
          type: "text",
          text: `Sent message ${data.id} at ${data.created_at}. Reactions: none yet.`,
        },
      ],
      structuredContent: { message },
    };
  },
});
