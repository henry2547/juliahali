/**
 * Tracks when the user last read each room, so the room list can show unread
 * badges and keep recently active rooms on top. Stored per device in
 * localStorage, like the draft and scroll-position keys.
 */

const SEEN_KEY = "julia-hali-rooms-seen";
const BASELINE_KEY = "julia-hali-rooms-baseline";

export const readRoomSeenMap = (): Record<string, string> => {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY) || "{}");
  } catch {
    return {};
  }
};

/**
 * Timestamp of the user's first ever visit to the room list. Rooms the user
 * has never opened count messages newer than this as unread — older history is
 * treated as already read instead of flooding a fresh device with badges.
 */
export const getRoomsBaseline = (): string => {
  const now = new Date().toISOString();
  if (typeof window === "undefined") return now;
  try {
    const existing = localStorage.getItem(BASELINE_KEY);
    if (existing) return existing;
    localStorage.setItem(BASELINE_KEY, now);
    return now;
  } catch {
    return now;
  }
};

export const markRoomSeenAt = (roomId: string, timestamp: string = new Date().toISOString()) => {
  if (typeof window === "undefined") return;
  try {
    const seen = readRoomSeenMap();
    seen[roomId] = timestamp;
    localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
  } catch {
    /* ignore quota / privacy-mode errors */
  }
};
