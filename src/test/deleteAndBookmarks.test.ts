/**
 * Two-device integration tests for:
 *   1. Account deletion → nickname is freed and messages soft-deleted.
 *   2. Bookmark add/remove syncing across two devices that share the same account.
 *
 * Backend is a thin in-memory mock of the parts of Supabase the flows touch.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { createHash } from "node:crypto";

interface SUser {
  id: string;
  auth_uid: string;
  nickname: string;
  is_deleted: boolean;
  reclaim_token_hash: string | null;
}
interface SMessage {
  id: string;
  user_id: string;
  nickname: string;
  text: string;
  is_deleted: boolean;
}
interface SLock { nickname: string; user_id: string; }
interface SBookmark {
  user_id: string;
  message_id: string;
  message_text: string;
  message_nickname: string;
  room_id: string | null;
  room_name: string | null;
  created_at: string;
}

const server = {
  users: [] as SUser[],
  locks: [] as SLock[],
  messages: [] as SMessage[],
  bookmarks: [] as SBookmark[],
  reset() {
    this.users = [];
    this.locks = [];
    this.messages = [];
    this.bookmarks = [];
  },
};

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

const makeClient = () => {
  let session: { user: { id: string } } | null = null;

  const requireUser = () => server.users.find((u) => u.auth_uid === session?.user.id) ?? null;

  return {
    auth: {
      getUser: async () => ({ data: { user: session?.user ?? null } }),
      signInAnonymously: async () => {
        const id = `anon-${Math.random().toString(36).slice(2, 10)}`;
        session = { user: { id } };
        return { data: { user: { id } }, error: null };
      },
      signOut: async () => { session = null; return { error: null }; },
    },
    rpc: async (name: string, args: any) => {
      if (name === "delete_account") {
        const u = requireUser();
        if (!u) return { error: { message: "Not authenticated" } };
        server.messages.forEach((m) => {
          if (m.user_id === u.id) {
            m.is_deleted = true;
            m.text = "";
            m.nickname = "Julia user";
          }
        });
        server.locks = server.locks.filter((l) => l.user_id !== u.id);
        u.is_deleted = true;
        u.nickname = "Julia user";
        u.reclaim_token_hash = null;
        return { error: null };
      }
      if (name === "set_reclaim_token") {
        const u = requireUser();
        if (u) u.reclaim_token_hash = sha(args.p_token);
        return { error: null };
      }
      if (name === "reclaim_nickname") {
        if (!session) return { data: null, error: null };
        const t = server.users.find((u) => u.nickname === args.p_nickname && !u.is_deleted);
        if (!t || !t.reclaim_token_hash) return { data: null, error: null };
        if (sha(args.p_token) !== t.reclaim_token_hash) return { data: null, error: null };
        t.auth_uid = session.user.id;
        return { data: t.id, error: null };
      }
      return { data: null, error: { message: "unknown rpc" } };
    },
    from: (table: string): any => {
      if (table === "users") {
        return {
          select: () => ({
            eq: (col: string, val: string) => ({
              maybeSingle: async () => {
                const r = server.users.find((u: any) => u[col] === val);
                return { data: r ?? null, error: null };
              },
              single: async () => {
                const r = server.users.find((u: any) => u[col] === val);
                return { data: r ?? null, error: r ? null : { message: "no rows" } };
              },
            }),
          }),
          insert: (row: any) => ({
            select: () => ({
              single: async () => {
                const u: SUser = {
                  id: `user-${server.users.length + 1}`,
                  auth_uid: row.auth_uid,
                  nickname: row.nickname,
                  is_deleted: false,
                  reclaim_token_hash: null,
                };
                server.users.push(u);
                return { data: u, error: null };
              },
            }),
          }),
        };
      }
      if (table === "active_nicknames") {
        return {
          select: () => ({
            eq: (col: string, val: string) => ({
              maybeSingle: async () => {
                const r = server.locks.find((l: any) => l[col] === val);
                return { data: r ?? null, error: null };
              },
            }),
          }),
          insert: async (row: SLock) => { server.locks.push(row); return { error: null }; },
        };
      }
      if (table === "messages") {
        return {
          insert: async (row: { user_id: string; nickname: string; text: string }) => {
            server.messages.push({
              id: `m-${server.messages.length + 1}`,
              user_id: row.user_id,
              nickname: row.nickname,
              text: row.text,
              is_deleted: false,
            });
            return { error: null };
          },
        };
      }
      if (table === "bookmarks") {
        const u = requireUser();
        return {
          select: () => ({
            eq: (_c: string, _v: string) => ({
              order: async () => {
                if (!u) return { data: [], error: null };
                const list = server.bookmarks
                  .filter((b) => b.user_id === u.id)
                  .sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at));
                return { data: list, error: null };
              },
            }),
          }),
          upsert: async (rows: any) => {
            const arr = Array.isArray(rows) ? rows : [rows];
            for (const r of arr) {
              const idx = server.bookmarks.findIndex(
                (b) => b.user_id === r.user_id && b.message_id === r.message_id
              );
              const row: SBookmark = {
                user_id: r.user_id,
                message_id: r.message_id,
                message_text: r.message_text,
                message_nickname: r.message_nickname,
                room_id: r.room_id ?? null,
                room_name: r.room_name ?? null,
                created_at: new Date().toISOString(),
              };
              if (idx >= 0) server.bookmarks[idx] = row;
              else server.bookmarks.push(row);
            }
            return { error: null };
          },
          delete: () => {
            const filters: Array<[string, string]> = [];
            const chain: any = {
              eq: (c: string, v: string) => {
                filters.push([c, v]);
                return chain;
              },
              then: undefined,
            };
            // Make awaitable by exposing a thenable-like flush
            return new Proxy(chain, {
              get(target, prop) {
                if (prop === "then") {
                  return (resolve: any) => {
                    server.bookmarks = server.bookmarks.filter((b) =>
                      !filters.every(([c, v]) => (b as any)[c] === v)
                    );
                    resolve({ error: null });
                  };
                }
                return target[prop];
              },
            });
          },
        };
      }
      throw new Error(`Unmocked table: ${table}`);
    },
  };
};

const createDevice = () => {
  const store = new Map<string, string>();
  const storage = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  };
  return { storage, sb: makeClient() };
};

const PREFIX = "julia-hali-reclaim:";
const tokenKey = (n: string) => PREFIX + n.toLowerCase();
const genToken = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, "0")).join("");

async function joinNew(d: ReturnType<typeof createDevice>, nickname: string) {
  const { sb, storage } = d;
  const { data: existing } = await sb.from("active_nicknames").select("*").eq("nickname", nickname).maybeSingle();
  if (existing) {
    const t = storage.getItem(tokenKey(nickname));
    if (!t) return { ok: false as const };
    await sb.auth.signInAnonymously();
    const { data: id } = await sb.rpc("reclaim_nickname", { p_nickname: nickname, p_token: t });
    if (!id) return { ok: false as const };
    return { ok: true as const, userId: id, reclaimed: true };
  }
  const { data: auth } = await sb.auth.signInAnonymously();
  const { data: u } = await sb.from("users").insert({ auth_uid: auth!.user.id, nickname }).select().single();
  await sb.from("active_nicknames").insert({ nickname, user_id: u.id });
  const t = genToken();
  await sb.rpc("set_reclaim_token", { p_token: t });
  storage.setItem(tokenKey(nickname), t);
  return { ok: true as const, userId: u.id, reclaimed: false };
}

describe("delete account flow", () => {
  beforeEach(() => server.reset());

  it("frees the nickname and soft-deletes the user's messages", async () => {
    const a = createDevice();
    const join = await joinNew(a, "alice");
    expect(join.ok).toBe(true);

    await a.sb.from("messages").insert({ user_id: join.userId!, nickname: "alice", text: "hi" });
    await a.sb.from("messages").insert({ user_id: join.userId!, nickname: "alice", text: "bye" });

    const { error } = await a.sb.rpc("delete_account", {});
    expect(error).toBeNull();

    expect(server.locks.find((l) => l.nickname === "alice")).toBeUndefined();
    expect(server.users.find((u) => u.id === join.userId)?.is_deleted).toBe(true);
    expect(server.messages.every((m) => m.is_deleted && m.text === "" && m.nickname === "Julia user")).toBe(true);

    // Another device can now claim the same nickname fresh
    const b = createDevice();
    const reclaim = await joinNew(b, "alice");
    expect(reclaim.ok).toBe(true);
    expect(reclaim.reclaimed).toBe(false);
  });

  it("requires an authenticated session", async () => {
    const a = createDevice();
    const { error } = await a.sb.rpc("delete_account", {});
    expect(error).toBeTruthy();
  });
});

describe("bookmark sync across two devices", () => {
  beforeEach(() => server.reset());

  it("a bookmark added on device A appears on device B after reclaim", async () => {
    const a = createDevice();
    const join = await joinNew(a, "alice");
    expect(join.ok).toBe(true);

    // Device A bookmarks a message
    await a.sb.from("bookmarks").upsert({
      user_id: join.userId!,
      message_id: "m-99",
      message_text: "hello world",
      message_nickname: "bob",
      room_id: "r1",
      room_name: "general",
    });
    expect(server.bookmarks).toHaveLength(1);

    // Device B reclaims same nickname and reads bookmarks
    await a.sb.auth.signOut();
    const b = createDevice();
    b.storage.setItem(tokenKey("alice"), a.storage.getItem(tokenKey("alice"))!);
    const j2 = await joinNew(b, "alice");
    expect(j2.ok && j2.reclaimed).toBe(true);

    const { data } = await b.sb.from("bookmarks").select("*").eq("user_id", j2.userId!).order();
    expect(data).toHaveLength(1);
    expect(data[0].message_id).toBe("m-99");
  });

  it("removing a bookmark on device B removes it for device A on next sync", async () => {
    const a = createDevice();
    const join = await joinNew(a, "alice");
    await a.sb.from("bookmarks").upsert({
      user_id: join.userId!,
      message_id: "m-7",
      message_text: "x",
      message_nickname: "n",
      room_id: null,
      room_name: null,
    });

    // Device B reclaims and deletes
    await a.sb.auth.signOut();
    const b = createDevice();
    b.storage.setItem(tokenKey("alice"), a.storage.getItem(tokenKey("alice"))!);
    const j2 = await joinNew(b, "alice");
    await b.sb.from("bookmarks").delete().eq("user_id", j2.userId!).eq("message_id", "m-7");

    expect(server.bookmarks).toHaveLength(0);

    // Device A re-syncs
    await b.sb.auth.signOut();
    const a2 = createDevice();
    a2.storage.setItem(tokenKey("alice"), a.storage.getItem(tokenKey("alice"))!);
    const j3 = await joinNew(a2, "alice");
    const { data } = await a2.sb.from("bookmarks").select("*").eq("user_id", j3.userId!).order();
    expect(data).toHaveLength(0);
  });
});
