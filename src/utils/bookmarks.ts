// Bookmarked messages — synced to backend so they survive across devices
// for the same reclaimed account, with a local cache for instant UX.
import { supabase } from "@/integrations/supabase/client";

const KEY = "julia-hali-bookmarks";

export interface Bookmark {
  id: string;            // message_id
  text: string;
  nickname: string;
  roomId: string;
  roomName?: string;
  savedAt: string;       // ISO
}

interface BookmarkRow {
  message_id: string;
  message_text: string;
  message_nickname: string;
  room_id: string | null;
  room_name: string | null;
  created_at: string;
}

const rowToBookmark = (r: BookmarkRow): Bookmark => ({
  id: r.message_id,
  text: r.message_text,
  nickname: r.message_nickname,
  roomId: r.room_id ?? "",
  roomName: r.room_name ?? undefined,
  savedAt: r.created_at,
});

export const getBookmarks = (): Bookmark[] => {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Bookmark[]) : [];
  } catch {
    return [];
  }
};

const writeAll = (list: Bookmark[]) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* ignore quota */
  }
};

const getOwnUserId = async (): Promise<string | null> => {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;
    const { data } = await supabase
      .from("users")
      .select("id")
      .eq("auth_uid", user.id)
      .maybeSingle();
    return data?.id ?? null;
  } catch {
    return null;
  }
};

export const isBookmarked = (id: string): boolean =>
  getBookmarks().some((b) => b.id === id);

export const toggleBookmark = (b: Bookmark): boolean => {
  const list = getBookmarks();
  const idx = list.findIndex((x) => x.id === b.id);
  const willBookmark = idx < 0;

  if (willBookmark) {
    list.unshift(b);
    writeAll(list.slice(0, 200));
  } else {
    list.splice(idx, 1);
    writeAll(list);
  }

  // Fire-and-forget cloud sync; never block UX.
  void (async () => {
    const userId = await getOwnUserId();
    if (!userId) return;
    if (willBookmark) {
      await supabase.from("bookmarks").upsert(
        {
          user_id: userId,
          message_id: b.id,
          message_text: b.text,
          message_nickname: b.nickname,
          room_id: b.roomId || null,
          room_name: b.roomName ?? null,
        },
        { onConflict: "user_id,message_id" }
      );
    } else {
      await supabase
        .from("bookmarks")
        .delete()
        .eq("user_id", userId)
        .eq("message_id", b.id);
    }
  })();

  return willBookmark;
};

export const removeBookmark = (id: string) => {
  writeAll(getBookmarks().filter((b) => b.id !== id));
  void (async () => {
    const userId = await getOwnUserId();
    if (!userId) return;
    await supabase.from("bookmarks").delete().eq("user_id", userId).eq("message_id", id);
  })();
};

/**
 * Pull the server's bookmark list, merge with local, and persist.
 * Call after login / reclaim so saves from another device appear.
 */
export const syncBookmarksFromServer = async (): Promise<Bookmark[]> => {
  const userId = await getOwnUserId();
  if (!userId) return getBookmarks();

  const { data, error } = await supabase
    .from("bookmarks")
    .select("message_id, message_text, message_nickname, room_id, room_name, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error || !data) return getBookmarks();

  const remote = data.map(rowToBookmark);
  const local = getBookmarks();
  const byId = new Map<string, Bookmark>();
  // Remote wins on conflict (it's the source of truth across devices).
  for (const b of local) byId.set(b.id, b);
  for (const b of remote) byId.set(b.id, b);
  const merged = Array.from(byId.values()).sort(
    (a, b) => +new Date(b.savedAt) - +new Date(a.savedAt)
  );
  writeAll(merged.slice(0, 200));

  // Push any local-only items up to the server (best-effort).
  const remoteIds = new Set(remote.map((r) => r.id));
  const localOnly = local.filter((b) => !remoteIds.has(b.id));
  if (localOnly.length > 0) {
    await supabase.from("bookmarks").upsert(
      localOnly.map((b) => ({
        user_id: userId,
        message_id: b.id,
        message_text: b.text,
        message_nickname: b.nickname,
        room_id: b.roomId || null,
        room_name: b.roomName ?? null,
      })),
      { onConflict: "user_id,message_id" }
    );
  }

  return merged;
};
