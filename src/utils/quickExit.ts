import { supabase } from "@/integrations/supabase/client";
import { panicWipeAll } from "@/utils/e2ee";

/**
 * Quick Exit: destroy every live E2EE session key, sign out, wipe every local
 * trace of the session, and land on the nickname entry screen. Recovery keys
 * are deliberately preserved so the user can sign back in to their own
 * nickname on this device.
 */
export const quickExit = async () => {
  // Wipe cryptographic key material and decrypted Whisper state first.
  panicWipeAll();

  try {
    await supabase.auth.signOut();
  } catch {
    // ignore — the local purge below still runs
  }

  try {
    Object.keys(localStorage)
      .filter(
        (k) =>
          (k.startsWith("julia-hali") && !k.startsWith("julia-hali-reclaim:")) ||
          k.startsWith("sb-")
      )
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore storage errors
  }

  sessionStorage.clear();
  // Skip the splash so Quick Exit lands straight on the nickname screen.
  sessionStorage.setItem("julia-splash-shown", "1");
  sessionStorage.setItem("julia-hali-just-logged-out", "1");
  window.location.replace("/");
};
