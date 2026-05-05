/**
 * Integration test for the nickname join → Quick Exit → reclaim flow,
 * simulated across two devices using two isolated `localStorage`-backed sessions.
 *
 * The Supabase client is mocked with an in-memory store that mimics the parts
 * of the schema the flow touches: `users`, `active_nicknames`, anonymous auth,
 * and the `reclaim_nickname` / `set_reclaim_token` RPCs.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";
import { createHash, webcrypto } from "node:crypto";

// ---- In-memory backend ----
interface ServerUser {
  id: string;
  auth_uid: string;
  nickname: string;
  reclaim_token_hash: string | null;
}
interface ServerNicknameLock {
  nickname: string;
  user_id: string;
}

const server = {
  users: [] as ServerUser[],
  locks: [] as ServerNicknameLock[],
  reset() {
    this.users = [];
    this.locks = [];
  },
};

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

// ---- Per-device "supabase client" factory ----
const createDeviceClient = () => {
  let session: { user: { id: string } } | null = null;

  const fromUsers = () => ({
    select: (_cols: string) => ({
      eq: (col: string, val: string) => ({
        maybeSingle: async () => {
          const row = server.users.find((u) => (u as any)[col] === val);
          return { data: row ?? null, error: null };
        },
        single: async () => {
          const row = server.users.find((u) => (u as any)[col] === val);
          return { data: row ?? null, error: row ? null : { message: "no rows" } };
        },
      }),
    }),
    insert: (row: { auth_uid: string; nickname: string }) => ({
      select: () => ({
        single: async () => {
          const newRow: ServerUser = {
            id: `user-${server.users.length + 1}`,
            auth_uid: row.auth_uid,
            nickname: row.nickname,
            reclaim_token_hash: null,
          };
          server.users.push(newRow);
          return { data: newRow, error: null };
        },
      }),
    }),
  });

  const fromActiveNicknames = () => ({
    select: (_cols: string) => ({
      eq: (col: string, val: string) => ({
        maybeSingle: async () => {
          const row = server.locks.find((l) => (l as any)[col] === val);
          return { data: row ?? null, error: null };
        },
        single: async () => {
          const row = server.locks.find((l) => (l as any)[col] === val);
          return { data: row ?? null, error: row ? null : { message: "no rows" } };
        },
      }),
    }),
    insert: async (row: { nickname: string; user_id: string }) => {
      server.locks.push({ nickname: row.nickname, user_id: row.user_id });
      return { error: null };
    },
  });

  return {
    auth: {
      getUser: async () => ({ data: { user: session?.user ?? null } }),
      signInAnonymously: async () => {
        const id = `anon-${Math.random().toString(36).slice(2, 10)}`;
        session = { user: { id } };
        return { data: { user: { id } }, error: null };
      },
      signOut: async () => {
        session = null;
        return { error: null };
      },
    },
    from: (table: string) => {
      if (table === "users") return fromUsers() as any;
      if (table === "active_nicknames") return fromActiveNicknames() as any;
      throw new Error(`Unmocked table: ${table}`);
    },
    rpc: async (name: string, args: any) => {
      if (name === "set_reclaim_token") {
        if (!session) return { error: { message: "Not authenticated" } };
        const u = server.users.find((x) => x.auth_uid === session!.user.id);
        if (u) u.reclaim_token_hash = sha256(args.p_token);
        return { data: null, error: null };
      }
      if (name === "reclaim_nickname") {
        if (!session) return { data: null, error: { message: "Not authenticated" } };
        const target = server.users.find((u) => u.nickname === args.p_nickname);
        if (!target || !target.reclaim_token_hash) return { data: null, error: null };
        if (sha256(args.p_token) !== target.reclaim_token_hash) {
          return { data: null, error: null };
        }
        target.auth_uid = session.user.id;
        return { data: target.id, error: null };
      }
      return { data: null, error: { message: "unknown rpc" } };
    },
  };
};

// ---- Per-device "browser" with isolated localStorage ----
const createDevice = () => {
  const store = new Map<string, string>();
  const localStorageMock = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() {
      return store.size;
    },
  };
  return { storage: localStorageMock, supabase: createDeviceClient() };
};

// ---- Flow helpers (mirrors what Landing.tsx does) ----
const PREFIX = "julia-hali-reclaim:";
const tokenKey = (nick: string) => PREFIX + nick.toLowerCase();
const generateToken = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
    b.toString(16).padStart(2, "0")
  ).join("");

async function joinAsNewUser(
  device: ReturnType<typeof createDevice>,
  nickname: string
) {
  const sb = device.supabase;
  const { data: existing } = await sb
    .from("active_nicknames")
    .select("*")
    .eq("nickname", nickname)
    .maybeSingle();

  if (existing) {
    const localToken = device.storage.getItem(tokenKey(nickname));
    if (!localToken) return { ok: false, reason: "taken" as const };

    await sb.auth.signInAnonymously();
    const { data: id, error } = await sb.rpc("reclaim_nickname", {
      p_nickname: nickname,
      p_token: localToken,
    });
    if (error || !id) {
      await sb.auth.signOut();
      return { ok: false, reason: "wrong-token" as const };
    }
    return { ok: true, reason: "reclaimed" as const, userId: id };
  }

  const { data: auth } = await sb.auth.signInAnonymously();
  const { data: user } = await sb
    .from("users")
    .insert({ auth_uid: auth!.user.id, nickname })
    .select()
    .single();
  await sb.from("active_nicknames").insert({ nickname, user_id: user!.id });

  const token = generateToken();
  await sb.rpc("set_reclaim_token", { p_token: token });
  device.storage.setItem(tokenKey(nickname), token);

  return { ok: true, reason: "created" as const, userId: user!.id };
}

function quickExit(device: ReturnType<typeof createDevice>) {
  // Replicates the Quick Exit logic in HeaderMenu/PanicButton:
  // wipe everything except reclaim tokens.
  const keep: Array<[string, string]> = [];
  for (let i = 0; i < device.storage.length; i++) {
    const k = device.storage.key(i)!;
    if (k.startsWith(PREFIX)) keep.push([k, device.storage.getItem(k)!]);
  }
  device.storage.clear();
  keep.forEach(([k, v]) => device.storage.setItem(k, v));
  return device.supabase.auth.signOut();
}

// ---- Tests ----
describe("nickname join → Quick Exit → reclaim across two devices", () => {
  beforeEach(() => {
    server.reset();
    if (!globalThis.crypto) {
      // jsdom usually provides this, but be safe.
      // @ts-ignore
      globalThis.crypto = require("crypto").webcrypto;
    }
  });

  it("device A creates a nickname; device B cannot steal it", async () => {
    const deviceA = createDevice();
    const deviceB = createDevice();

    const a = await joinAsNewUser(deviceA, "alice");
    expect(a.ok).toBe(true);
    expect(a.reason).toBe("created");

    const b = await joinAsNewUser(deviceB, "alice");
    expect(b.ok).toBe(false);
    expect(b.reason).toBe("taken");
  });

  it("device A can Quick Exit and log back in with the same nickname", async () => {
    const deviceA = createDevice();
    const first = await joinAsNewUser(deviceA, "alice");
    expect(first.ok).toBe(true);

    await quickExit(deviceA);
    expect(deviceA.storage.getItem(tokenKey("alice"))).toBeTruthy();

    const second = await joinAsNewUser(deviceA, "alice");
    expect(second.ok).toBe(true);
    expect(second.reason).toBe("reclaimed");
    expect(second.userId).toBe(first.userId);
  });

  it("device B without the reclaim token still cannot take a logged-out nickname", async () => {
    const deviceA = createDevice();
    const deviceB = createDevice();

    await joinAsNewUser(deviceA, "alice");
    await quickExit(deviceA);

    const b = await joinAsNewUser(deviceB, "alice");
    expect(b.ok).toBe(false);
    expect(b.reason).toBe("taken");
  });

  it("device B with a forged token is rejected by reclaim_nickname", async () => {
    const deviceA = createDevice();
    const deviceB = createDevice();

    await joinAsNewUser(deviceA, "alice");
    await quickExit(deviceA);

    // Plant a fake token on device B for the same nickname.
    deviceB.storage.setItem(tokenKey("alice"), "deadbeef".repeat(8));

    const b = await joinAsNewUser(deviceB, "alice");
    expect(b.ok).toBe(false);
    expect(b.reason).toBe("wrong-token");
  });

  it("two separate nicknames coexist on two devices independently", async () => {
    const deviceA = createDevice();
    const deviceB = createDevice();

    const a = await joinAsNewUser(deviceA, "alice");
    const b = await joinAsNewUser(deviceB, "bob");

    expect(a.ok && b.ok).toBe(true);
    expect(server.users.map((u) => u.nickname).sort()).toEqual(["alice", "bob"]);

    // Each device only knows its own token.
    expect(deviceA.storage.getItem(tokenKey("alice"))).toBeTruthy();
    expect(deviceA.storage.getItem(tokenKey("bob"))).toBeNull();
    expect(deviceB.storage.getItem(tokenKey("bob"))).toBeTruthy();
    expect(deviceB.storage.getItem(tokenKey("alice"))).toBeNull();
  });
});
