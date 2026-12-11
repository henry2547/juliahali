/**
 * Session registry + panic wipe for Whisper DMs.
 *
 * The Web Crypto primitives live in `@/utils/crypto`; this module keeps the
 * historical import path used by the chat UI and Quick Exit.
 */
export {
  registerCryptoSession as registerSession,
  purgeCryptoSession as panicWipeAll,
  type SafetyNumber,
} from "@/utils/crypto";
