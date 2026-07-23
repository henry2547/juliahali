import { auth, defineMcp } from "@lovable.dev/mcp-js";
import listRoomsTool from "./tools/list-rooms";
import listRecentMessagesTool from "./tools/list-recent-messages";
import listMyBookmarksTool from "./tools/list-my-bookmarks";
import sendMessageTool from "./tools/send-message";
import listRecentEventsTool from "./tools/list-recent-events";

const projectRef = import.meta.env.VITE_SUPABASE_PROJECT_ID ?? "project-ref-unset";

export default defineMcp({
  name: "julia-mcp",
  title: "Julia",
  version: "0.1.0",
  instructions:
    "Tools for the Julia anonymous chat app. Use `list_rooms` to discover rooms, `list_recent_messages` to read a room, `list_my_bookmarks` to see the signed-in user's saved messages, `send_message` to post as the signed-in user, and `list_recent_events` to poll for new messages/replies/reactions since a cursor (streaming pattern).",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
  }),
  tools: [
    listRoomsTool,
    listRecentMessagesTool,
    listMyBookmarksTool,
    sendMessageTool,
    listRecentEventsTool,
  ],
});
