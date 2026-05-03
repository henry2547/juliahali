// Local device token used to reclaim a nickname after Quick Exit / logout.
// Stored per-nickname so multiple users on a shared device can each reclaim theirs.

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
