import { supabase } from "@/integrations/supabase/client";

/**
 * Moderator actions backed by the existing security-definer RPCs.
 * The caller must be signed in as a moderator/admin; the database re-checks
 * the role on every call.
 */

export const BAN_REASONS = [
  "harassment",
  "spam",
  "hate",
  "nsfw",
  "impersonation",
  "other",
] as const;

export type BanReason = (typeof BAN_REASONS)[number];

export interface BanResult {
  ok: boolean;
  error?: string;
}

export const banUser = async (
  userId: string,
  reason: string | null,
  until: string | null
): Promise<BanResult> => {
  const { error } = await supabase.rpc("mod_ban_user", {
    p_user_id: userId,
    p_reason: reason ?? undefined,
    p_until: until ?? undefined,
  });
  if (error) return { ok: false, error: error.message };

  // Real-time severance: tell the user's open tabs to flip to the Banned screen.
  try {
    const ch = supabase.channel("user-events");
    await ch.subscribe();
    await ch.send({
      type: "broadcast",
      event: "FORCE_EXIT",
      payload: { targetUid: userId, reason, until },
    });
    setTimeout(() => supabase.removeChannel(ch), 1000);
  } catch {
    // non-fatal — the database listener still picks up the ban
  }

  return { ok: true };
};

export const unbanUser = async (userId: string): Promise<BanResult> => {
  const { error } = await supabase.rpc("mod_unban_user", { p_user_id: userId });
  return error ? { ok: false, error: error.message } : { ok: true };
};

export const removeMessage = async (messageId: string): Promise<BanResult> => {
  const { error } = await supabase.rpc("mod_soft_delete_message", { p_message_id: messageId });
  return error ? { ok: false, error: error.message } : { ok: true };
};

export const dismissReports = async (messageId: string): Promise<BanResult> => {
  const { error } = await supabase.rpc("mod_dismiss_reports", { p_message_id: messageId });
  return error ? { ok: false, error: error.message } : { ok: true };
};

/** Turn a duration choice into the ban's expiry timestamp (null = permanent). */
export const banUntilFromHours = (hours: number | null): string | null =>
  hours && Number.isFinite(hours) && hours > 0
    ? new Date(Date.now() + hours * 3_600_000).toISOString()
    : null;
