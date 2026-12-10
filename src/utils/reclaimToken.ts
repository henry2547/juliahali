// Local device token used to reclaim a nickname after Quick Exit / logout.
// Stored per-nickname so multiple users on a shared device can each reclaim theirs.
// The key is 64 hex characters (32 random bytes) and is bound to the nickname
// server-side as a SHA-256 hash, so it can restore the account on any device.

const PREFIX = "julia-hali-reclaim:";

export const getReclaimToken = (nickname: string): string | null => {
  try {
    return localStorage.getItem(PREFIX + nickname.toLowerCase());
  } catch {
    return null;
  }
};

export const setReclaimToken = (nickname: string, token: string) => {
  try {
    localStorage.setItem(PREFIX + nickname.toLowerCase(), token);
  } catch {
    // ignore
  }
};

export const generateReclaimToken = (): string => {
  const arr = new Uint8Array(32);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
};

/** SHA-256 of the key as lowercase hex — the same value the server stores. */
export const hashReclaimKey = async (raw: string): Promise<string> => {
  const bytes = new TextEncoder().encode(normalizeReclaimKey(raw));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
};

/** Strip spaces/dashes and lowercase so pasted keys always match. */
export const normalizeReclaimKey = (raw: string): string =>
  raw.replace(/[^0-9a-fA-F]/g, "").toLowerCase();

export const isValidReclaimKey = (raw: string): boolean =>
  /^[0-9a-f]{64}$/.test(normalizeReclaimKey(raw));

/** Group the 64-char key into readable 8-character blocks. */
export const formatReclaimKey = (key: string): string =>
  normalizeReclaimKey(key).replace(/(.{8})/g, "$1 ").trim();

/** Download the recovery key as a plain-text file the user can keep safe. */
export const downloadReclaimKey = (nickname: string, key: string) => {
  const safeNick = nickname.replace(/[^a-z0-9_-]+/gi, "-").toLowerCase();
  const body = [
    "Julia — Account Recovery Key",
    "================================",
    "",
    `Nickname: ${nickname}`,
    `Key: ${normalizeReclaimKey(key)}`,
    `Created: ${new Date().toLocaleString()}`,
    "",
    "Keep this file private.",
    "Anyone with this key can sign in to this nickname on any device.",
    "Julia never asks you for this key in chat. There is no password reset —",
    "if you lose it, this nickname cannot be recovered.",
    "",
    "To restore: open Julia, choose \"I have a recovery key\", then enter your",
    "nickname and this key.",
    "",
  ].join("\n");

  const blob = new Blob([body], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `julia-recovery-${safeNick || "key"}.txt`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
