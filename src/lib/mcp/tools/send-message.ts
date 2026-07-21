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
      .select()
      .single();
    if (error) {
      return { content: [{ type: "text", text: error.message }], isError: true };
    }
    return {
      content: [{ type: "text", text: `Sent: ${data.id}` }],
      structuredContent: { message: data },
    };
  },
});
