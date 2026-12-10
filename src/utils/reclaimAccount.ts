import { supabase } from "@/integrations/supabase/client";
import { normalizeReclaimKey, setReclaimToken } from "@/utils/reclaimToken";

/**
 * Bind a recovery key to a profile.
 *
 * The `set_reclaim_token` RPC hashes the key server-side and stores it in a
 * table the browser cannot read. The old client-side fallback wrote the hash
 * straight to `users.reclaim_token_hash`, which exposed every user's recovery
 * credential to every signed-in visitor — it is gone for good.
 */
export interface BindReclaimResult {
  ok: boolean;
  error?: string;
}

export const bindReclaimKey = async (
  _userId: string,
  key: string
): Promise<BindReclaimResult> => {
  const { error } = await supabase.rpc("set_reclaim_token", { p_token: key });
  if (!error) return { ok: true };

  console.error("set_reclaim_token failed:", error.message);
  return { ok: false, error: error.message };
};

/** True when the server function itself is missing its hashing primitive. */
export const isRecoveryFunctionUnavailable = (error: { code?: string; message?: string }) =>
  error.code === "42883" ||
  error.code === "PGRST202" ||
  /digest\(|does not exist|could not find the function/i.test(error.message ?? "");

export interface ReclaimByKeyResult {
  ok: boolean;
  nickname?: string;
  error?: "no_match" | "unavailable" | "unknown";
  message?: string;
}

/**
 * Restore a profile from its recovery key alone.
 *
 * `reclaim_by_key` looks the profile up by the stored SHA-256 hash of the key,
 * rebinds it to a fresh anonymous session and returns the restored nickname —
 * so a new device never has to know the nickname first.
 */
export const reclaimAccountByKey = async (rawKey: string): Promise<ReclaimByKeyResult> => {
  const key = normalizeReclaimKey(rawKey);

  try {
    // Always start from a clean anonymous session before rebinding the profile.
    await supabase.auth.signOut();
    const { error: authError } = await supabase.auth.signInAnonymously();
    if (authError) throw authError;

    const { data, error } = await supabase.rpc("reclaim_by_key", { p_token: key });

    if (error) {
      await supabase.auth.signOut();
      return {
        ok: false,
        error: isRecoveryFunctionUnavailable(error) ? "unavailable" : "unknown",
        message: error.message,
      };
    }

    const nickname = typeof data === "string" ? data : null;
    if (!nickname) {
      await supabase.auth.signOut();
      return { ok: false, error: "no_match" };
    }

    setReclaimToken(nickname, key);
    return { ok: true, nickname };
  } catch (err) {
    try {
      await supabase.auth.signOut();
    } catch {
      // ignore
    }
    return {
      ok: false,
      error: "unknown",
      message: err instanceof Error ? err.message : String(err),
    };
  }
};
