import { describe, expect, it } from "vitest";
import { buildRoomActivity, type ActivityMessage } from "@/utils/roomActivity";

const at = (minutes: number) => new Date(Date.UTC(2026, 0, 1, 12, minutes)).toISOString();

const msg = (
  id: string,
  roomId: string,
  userId: string,
  minutes: number,
  text: string = id,
): ActivityMessage => ({
  id,
  room_id: roomId,
  user_id: userId,
  nickname: userId,
  text,
  created_at: at(minutes),
});

const rooms = ["r1", "r2", "r3"];

// Newest first, the order the room list query returns.
const messages: ActivityMessage[] = [
  msg("m5", "r2", "bob", 30, "latest in r2"),
  msg("m4", "r1", "me", 20, "mine in r1"),
  msg("m3", "r2", "bob", 10, "older in r2"),
  msg("m2", "r1", "bob", 5, "theirs in r1"),
];

describe("buildRoomActivity", () => {
  it("uses the newest message as each room's preview", () => {
    const activity = buildRoomActivity(rooms, messages, {}, at(0), "me");
    expect(activity.r2.latest?.text).toBe("latest in r2");
    expect(activity.r1.latest?.text).toBe("mine in r1");
    expect(activity.r3.latest).toBeNull();
  });

  it("counts only other people's messages newer than the room was read", () => {
    const activity = buildRoomActivity(rooms, messages, { r1: at(15) }, at(0), "me");
    expect(activity.r1.unread).toBe(0); // the only other message predates the visit
    expect(activity.r2.unread).toBe(2);
    expect(activity.r3.unread).toBe(0);
  });

  it("falls back to the baseline for rooms never opened", () => {
    const activity = buildRoomActivity(rooms, messages, { r1: at(15), r2: at(15) }, at(0), "me");
    expect(activity.r2.unread).toBe(1); // the :10 message is read, the :30 one is not
  });

  it("treats history older than the baseline as read", () => {
    const activity = buildRoomActivity(["r1"], [msg("old", "r1", "bob", -600)], {}, at(0), "me");
    expect(activity.r1.unread).toBe(0);
    expect(activity.r1.latest?.id).toBe("old");
  });

  it("ignores messages from rooms that are not listed", () => {
    const activity = buildRoomActivity(["r1"], [msg("x", "r9", "bob", 5)], {}, at(0), "me");
    expect(Object.keys(activity)).toEqual(["r1"]);
    expect(activity.r1.latest).toBeNull();
  });

  it("counts nothing before the signed-in user is known", () => {
    const activity = buildRoomActivity(rooms, messages, {}, at(0), undefined);
    expect(activity.r2.unread).toBe(0);
  });
});
