/**
 * Two-device integration tests for moderation:
 *   1. Report flow — a reporter on device B flags a message; report_count increments
 *      and the moderator dashboard sees it via realtime broadcast.
 *   2. Ban enforcement — banning the user blocks future inserts; the chat UI on the
 *      banned device is told via realtime that is_deleted flipped to true.
 *   3. Restricted-state — banned user cannot send; unban restores access live.
 *
 * Backend is an in-memory mock with a tiny pub/sub layer modeling supabase realtime.
 */
import { describe, it, expect, beforeEach } from "vitest";

type Listener = (payload: any) => void;

interface MUser {
  id: string;
  auth_uid: string;
  nickname: string;
  is_deleted: boolean;
  role?: "moderator" | "admin" | null;
}
interface MMessage {
  id: string;
  user_id: string;
  nickname: string;
  text: string;
  is_deleted: boolean;
  report_count: number;
  created_at: string;
}
interface MReport {
  id: string;
  message_id: string;
  reporter_id: string;
  reason: string;
}

const server = {
  users: [] as MUser[],
  messages: [] as MMessage[],
  reports: [] as MReport[],
  listeners: { messages: [] as Listener[], reports: [] as Listener[], users: [] as Listener[] },
  reset() {
    this.users = [];
    this.messages = [];
    this.reports = [];
    this.listeners = { messages: [], reports: [], users: [] };
  },
  broadcast(table: "messages" | "reports" | "users", payload: any) {
    for (const l of this.listeners[table]) l(payload);
  },
};

const makeClient = () => {
  let session: { user: { id: string } } | null = null;
  const me = () => server.users.find((u) => u.auth_uid === session?.user.id) ?? null;

  return {
    auth: {
      signInAnonymously: async () => {
        const id = `anon-${Math.random().toString(36).slice(2, 10)}`;
        session = { user: { id } };
        return { data: { user: { id } }, error: null };
      },
      getUser: async () => ({ data: { user: session?.user ?? null } }),
      signOut: async () => { session = null; return { error: null }; },
    },
    rpc: async (name: string, args: any) => {
      const u = me();
      if (name === "mod_soft_delete_message") {
        if (!u || !u.role) return { error: { message: "Forbidden" } };
        const m = server.messages.find((x) => x.id === args.p_message_id);
        if (m) { m.is_deleted = true; m.text = ""; server.broadcast("messages", { eventType: "UPDATE", new: m }); }
        return { error: null };
      }
      if (name === "mod_dismiss_reports") {
        if (!u || !u.role) return { error: { message: "Forbidden" } };
        server.reports = server.reports.filter((r) => r.message_id !== args.p_message_id);
        const m = server.messages.find((x) => x.id === args.p_message_id);
        if (m) { m.report_count = 0; server.broadcast("messages", { eventType: "UPDATE", new: m }); }
        return { error: null };
      }
      if (name === "mod_ban_user") {
        if (!u || !u.role) return { error: { message: "Forbidden" } };
        const t = server.users.find((x) => x.id === args.p_user_id);
        if (t) { t.is_deleted = true; server.broadcast("users", { eventType: "UPDATE", new: t }); }
        return { error: null };
      }
      if (name === "mod_unban_user") {
        if (!u || !u.role) return { error: { message: "Forbidden" } };
        const t = server.users.find((x) => x.id === args.p_user_id);
        if (t) { t.is_deleted = false; server.broadcast("users", { eventType: "UPDATE", new: t }); }
        return { error: null };
      }
      return { data: null, error: { message: "unknown rpc" } };
    },
    channel: (_name: string) => {
      const subs: Array<{ table: string; fn: Listener }> = [];
      const api: any = {
        on: (_event: string, cfg: { table: string }, fn: Listener) => {
          subs.push({ table: cfg.table, fn });
          return api;
        },
        subscribe: () => {
          for (const s of subs) {
            if (s.table === "messages") server.listeners.messages.push(s.fn);
            if (s.table === "message_reports") server.listeners.reports.push(s.fn);
            if (s.table === "users") server.listeners.users.push(s.fn);
          }
          return api;
        },
      };
      return api;
    },
    from: (table: string): any => {
      const u = me();
      if (table === "users") {
        return {
          insert: (row: any) => ({
            select: () => ({
              single: async () => {
                const nu: MUser = {
                  id: `u-${server.users.length + 1}`,
                  auth_uid: row.auth_uid,
                  nickname: row.nickname,
                  is_deleted: false,
                  role: row.role ?? null,
                };
                server.users.push(nu);
                return { data: nu, error: null };
              },
            }),
          }),
        };
      }
      if (table === "messages") {
        return {
          insert: async (row: any) => {
            if (!u) return { error: { message: "Not authenticated" } };
            // Mirror RLS: banned users can't insert
            if (u.is_deleted) return { error: { message: "RLS: banned" } };
            const m: MMessage = {
              id: `m-${server.messages.length + 1}`,
              user_id: row.user_id,
              nickname: row.nickname,
              text: row.text,
              is_deleted: false,
              report_count: 0,
              created_at: new Date().toISOString(),
            };
            server.messages.push(m);
            server.broadcast("messages", { eventType: "INSERT", new: m });
            return { error: null };
          },
        };
      }
      if (table === "message_reports") {
        return {
          insert: async (row: { message_id: string; reporter_id: string; reason: string }) => {
            if (server.reports.some((r) => r.message_id === row.message_id && r.reporter_id === row.reporter_id)) {
              return { error: { code: "23505", message: "duplicate" } };
            }
            const r: MReport = { id: `r-${server.reports.length + 1}`, ...row };
            server.reports.push(r);
            const m = server.messages.find((x) => x.id === row.message_id);
            if (m) { m.report_count += 1; server.broadcast("messages", { eventType: "UPDATE", new: m }); }
            server.broadcast("reports", { eventType: "INSERT", new: r });
            return { error: null };
          },
        };
      }
      throw new Error(`Unmocked table ${table}`);
    },
  };
};

async function joinUser(sb: ReturnType<typeof makeClient>, nickname: string, role?: "moderator") {
  const { data: auth } = await sb.auth.signInAnonymously();
  const { data: u } = await sb.from("users").insert({ auth_uid: auth!.user.id, nickname, role }).select().single();
  return u as MUser;
}

describe("report flow", () => {
  beforeEach(() => server.reset());

  it("device B reporting a message increments count and reaches moderator dashboard live", async () => {
    const author = makeClient();
    const aUser = await joinUser(author, "alice");

    const reporter = makeClient();
    const rUser = await joinUser(reporter, "bob");

    // moderator dashboard listening
    const mod = makeClient();
    await joinUser(mod, "mod", "moderator");
    let received: any = null;
    mod.channel("mod-dashboard")
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, (p) => { received = p; })
      .subscribe();

    await author.from("messages").insert({ user_id: aUser.id, nickname: "alice", text: "spammy" });
    const msgId = server.messages[0].id;

    await reporter.from("message_reports").insert({
      message_id: msgId, reporter_id: rUser.id, reason: "spam",
    });

    expect(server.messages[0].report_count).toBe(1);
    expect(received?.eventType).toBe("UPDATE");
    expect(received.new.report_count).toBe(1);
  });

  it("a duplicate report from the same reporter is rejected", async () => {
    const author = makeClient();
    const a = await joinUser(author, "alice");
    const reporter = makeClient();
    const r = await joinUser(reporter, "bob");
    await author.from("messages").insert({ user_id: a.id, nickname: "alice", text: "x" });
    const id = server.messages[0].id;
    await reporter.from("message_reports").insert({ message_id: id, reporter_id: r.id, reason: "spam" });
    const { error } = await reporter.from("message_reports").insert({
      message_id: id, reporter_id: r.id, reason: "spam",
    });
    expect((error as any)?.code).toBe("23505");
  });
});

describe("ban + restricted-state across two devices", () => {
  beforeEach(() => server.reset());

  it("banning blocks new sends and notifies the banned device live; unban restores", async () => {
    // Device A (target user) listening to its own profile
    const a = makeClient();
    const aUser = await joinUser(a, "alice");

    let myProfile: MUser = { ...aUser };
    a.channel(`user-ban-${aUser.id}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "users" }, (p) => {
        if (p.new.id === aUser.id) myProfile = { ...myProfile, ...p.new };
      })
      .subscribe();

    // Device B (moderator) bans
    const mod = makeClient();
    await joinUser(mod, "mod", "moderator");
    const { error: banErr } = await mod.rpc("mod_ban_user", { p_user_id: aUser.id });
    expect(banErr).toBeNull();

    // Banned device sees update
    expect(myProfile.is_deleted).toBe(true);

    // RLS-mirrored insert is blocked
    const { error: sendErr } = await a.from("messages").insert({
      user_id: aUser.id, nickname: "alice", text: "hello?",
    });
    expect(sendErr).toBeTruthy();

    // Unban from moderator
    const { error: unbanErr } = await mod.rpc("mod_unban_user", { p_user_id: aUser.id });
    expect(unbanErr).toBeNull();
    expect(myProfile.is_deleted).toBe(false);

    // Sending works again
    const { error: ok } = await a.from("messages").insert({
      user_id: aUser.id, nickname: "alice", text: "back",
    });
    expect(ok).toBeNull();
  });

  it("non-moderators cannot ban or unban", async () => {
    const a = makeClient();
    const aUser = await joinUser(a, "alice");
    const stranger = makeClient();
    await joinUser(stranger, "eve");
    const { error: e1 } = await stranger.rpc("mod_ban_user", { p_user_id: aUser.id });
    expect(e1).toBeTruthy();
    const { error: e2 } = await stranger.rpc("mod_unban_user", { p_user_id: aUser.id });
    expect(e2).toBeTruthy();
  });
});
