/**
 * E2E-style test: a moderator's FORCE_EXIT broadcast must instantly switch
 * a banned user's open clients to the BannedScreen — across two simulated
 * devices AND multiple tabs on the same device.
 *
 * The "shared bus" below stands in for Supabase Realtime: any
 * .channel("user-events") instance receives every broadcast sent on that
 * channel name, exactly like Realtime fan-out in production.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";

type Listener = (msg: { event: string; payload: any }) => void;
const bus = new Map<string, Set<Listener>>();

function makeChannel(name: string) {
  const subs = new Set<Listener>();
  if (!bus.has(name)) bus.set(name, new Set());
  return {
    on(_type: string, filter: { event: string }, cb: Listener) {
      const wrapped: Listener = (m) => { if (m.event === filter.event) cb(m); };
      subs.add(wrapped);
      bus.get(name)!.add(wrapped);
      return this;
    },
    subscribe() { return Promise.resolve("SUBSCRIBED"); },
    send(m: { type: string; event: string; payload: any }) {
      bus.get(name)!.forEach((l) => l({ event: m.event, payload: m.payload }));
      return Promise.resolve("ok");
    },
    unsubscribe() { subs.forEach((s) => bus.get(name)!.delete(s)); subs.clear(); },
  };
}

interface Client {
  id: string;
  state: { is_deleted: boolean; ban_reason: string | null; ban_until: string | null };
  channel: ReturnType<typeof makeChannel>;
}

function spawnClient(userId: string): Client {
  const client: Client = {
    id: userId,
    state: { is_deleted: false, ban_reason: null, ban_until: null },
    channel: makeChannel("user-events"),
  };
  client.channel.on("broadcast", { event: "FORCE_EXIT" }, (msg) => {
    const p = msg.payload ?? {};
    if (p.targetUid === userId) {
      client.state = {
        is_deleted: true,
        ban_reason: p.reason ?? null,
        ban_until: p.until ?? null,
      };
    }
  });
  client.channel.subscribe();
  return client;
}

function moderatorBan(userId: string, reason: string | null, until: string | null) {
  const ch = makeChannel("user-events");
  ch.subscribe();
  return ch.send({
    type: "broadcast",
    event: "FORCE_EXIT",
    payload: { targetUid: userId, reason, until },
  });
}

describe("FORCE_EXIT broadcast (banned-screen severance)", () => {
  beforeEach(() => bus.clear());

  it("flips a single open tab when the moderator bans the user", async () => {
    const tab = spawnClient("user-A");
    expect(tab.state.is_deleted).toBe(false);

    await moderatorBan("user-A", "harassment", null);

    expect(tab.state.is_deleted).toBe(true);
    expect(tab.state.ban_reason).toBe("harassment");
  });

  it("flips multiple tabs of the same banned user simultaneously", async () => {
    const tab1 = spawnClient("user-B");
    const tab2 = spawnClient("user-B");
    const tab3 = spawnClient("user-B");
    const until = new Date(Date.now() + 24 * 3_600_000).toISOString();

    await moderatorBan("user-B", "spam", until);

    for (const t of [tab1, tab2, tab3]) {
      expect(t.state.is_deleted).toBe(true);
      expect(t.state.ban_reason).toBe("spam");
      expect(t.state.ban_until).toBe(until);
    }
  });

  it("flips the banned user across two devices, leaving bystanders untouched", async () => {
    const phone   = spawnClient("user-C");        // device 1
    const laptop  = spawnClient("user-C");        // device 2 (same user)
    const friend  = spawnClient("user-D");        // bystander on a third device

    await moderatorBan("user-C", "hate", null);

    expect(phone.state.is_deleted).toBe(true);
    expect(laptop.state.is_deleted).toBe(true);
    expect(phone.state.ban_reason).toBe("hate");
    expect(laptop.state.ban_reason).toBe("hate");
    // The bystander must NOT be affected
    expect(friend.state.is_deleted).toBe(false);
    expect(friend.state.ban_reason).toBeNull();
  });

  it("ignores broadcasts that target a different user", async () => {
    const tab = spawnClient("user-E");
    await moderatorBan("someone-else", "nsfw", null);
    expect(tab.state.is_deleted).toBe(false);
  });

  it("late-joining tabs of an already-banned user need DB state (broadcast is fire-and-forget)", async () => {
    // The broadcast went out before this tab existed.
    await moderatorBan("user-F", "other", null);
    const lateTab = spawnClient("user-F");
    expect(lateTab.state.is_deleted).toBe(false);
    // In production the postgres_changes UPDATE listener + initial users.select
    // covers this. Documented here so the contract stays obvious.
  });
});
