// Everything Julia keeps on this device lives under `julia-hali*` keys
// (drafts, scroll positions, bookmarks, saved affirmations, preferences) plus
// the Supabase session under `sb-*`. Recovery keys are the only exception:
// they are identity, not chat history, so they survive unless explicitly wiped.

const RECLAIM_PREFIX = "julia-hali-reclaim:";

export interface LocalWipeResult {
  keysRemoved: number;
}

/**
 * Clear cached chat data from this device.
 * @param includeRecoveryKeys also forget saved recovery keys (full identity reset)
 */
export const clearLocalChatData = (includeRecoveryKeys = false): LocalWipeResult => {
  let keysRemoved = 0;
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith("julia-hali") || k.startsWith("sb-"))
      .filter((k) => includeRecoveryKeys || !k.startsWith(RECLAIM_PREFIX))
      .forEach((k) => {
        localStorage.removeItem(k);
        keysRemoved += 1;
      });
  } catch {
    // storage blocked — nothing to clear
  }

  try {
    const splash = sessionStorage.getItem("julia-splash-shown");
    sessionStorage.clear();
    if (splash) sessionStorage.setItem("julia-splash-shown", splash);
  } catch {
    // ignore storage errors
  }

  return { keysRemoved };
};

/** Number of local chat-related entries currently cached on this device. */
export const countLocalChatData = (includeRecoveryKeys = false): number => {
  try {
    return Object.keys(localStorage)
      .filter((k) => k.startsWith("julia-hali"))
      .filter((k) => includeRecoveryKeys || !k.startsWith(RECLAIM_PREFIX)).length;
  } catch {
    return 0;
  }
};
