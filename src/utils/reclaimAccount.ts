import { supabase } from "@/integrations/supabase/client";
import { hashReclaimKey } from "@/utils/reclaimToken";

/**
 * Bind a recovery key to a profile.
 *
 * Primary path: the `set_reclaim_token` RPC hashes the key server-side.
 * Fallback: some hosted projects are missing pgcrypto's `digest()` (the RPC
 * fails with 42883). The owner may still write the identical SHA-256 hash
 * through the `users` RLS update policy, so the key keeps working once the
 * server function is repaired by the included migration.
 */
export interface BindReclaimResult {
  ok: boolean;
  error?: string;
  fallback?: boolean;
}

export const bindReclaimKey = async (
  userId: string,
  key: string
): Promise<BindReclaimResult> => {
  const { error } = await supabase.rpc("set_reclaim_token", { p_token: key });
  if (!error) return { ok: true };

  console.warn("set_reclaim_token failed; storing the SHA-256 hash directly:", error.message);

  const hash = await hashReclaimKey(key);
  const { error: hashError } = await supabase
    .from("users")
    .update({ reclaim_token_hash: hash })
    .eq("id", userId);

  if (hashError) return { ok: false, error: hashError.message };
  return { ok: true, fallback: true };
};

/** True when the server function itself is missing its hashing primitive. */
export const isRecoveryFunctionUnavailable = (error: { code?: string; message?: string }) =>
  error.code === "42883" || /digest\(|does not exist/i.test(error.message ?? "");
