// Local-only bookmarked messages. No server data leaves the device.
const KEY = "julia-hali-bookmarks";

export interface Bookmark {
  id: string;
  text: string;
  nickname: string;
  roomId: string;
  roomName?: string;
  savedAt: string; // ISO
}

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
    // ignore quota
  }
};

export const isBookmarked = (id: string): boolean =>
  getBookmarks().some((b) => b.id === id);

export const toggleBookmark = (b: Bookmark): boolean => {
  const list = getBookmarks();
  const idx = list.findIndex((x) => x.id === b.id);
  if (idx >= 0) {
    list.splice(idx, 1);
    writeAll(list);
    return false;
  }
  list.unshift(b);
  writeAll(list.slice(0, 200));
  return true;
};

export const removeBookmark = (id: string) => {
  writeAll(getBookmarks().filter((b) => b.id !== id));
};
