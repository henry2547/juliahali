import {
  DECRYPTION_FAILED,
  decryptPayload,
  deriveSharedKey,
  encryptPayload,
  generateECDHKeyPair,
  generateSafetyNumber,
  type ECDHKeyPair,
  type EncryptedPayload,
  type SafetyNumber,
} from "@/utils/crypto";
import type { WhisperPlaintext } from "@/utils/whisperMessages";

/**
 * One ephemeral cipher per Whisper session. The private key never leaves this
 * object, and `destroy()` drops every reference so a panic exit can wipe it.
 *
 * The session id (the DM request UUID) salts the HKDF derivation, so keys are
 * bound to the conversation as well as to both ephemeral public keys.
 */
export class WhisperCipher {
  private keyPair: ECDHKeyPair | null = null;
  private sharedKey: CryptoKey | null = null;
  private peerPublicKey: string | null = null;
  private destroyed = false;

  constructor(private readonly sessionId: string) {}

  get ready(): boolean {
    return !this.destroyed && this.sharedKey !== null;
  }

  /** Generate the ephemeral keypair and return our public key to broadcast. */
  async init(): Promise<string | null> {
    if (this.destroyed) return null;
    const keyPair = await generateECDHKeyPair();
    // The session may have been wiped while the keypair was being generated.
    if (this.destroyed) return null;
    this.keyPair = keyPair;
    return keyPair.rawPublicKey;
  }

  /**
   * Derive the shared AES key from the peer's public key.
   * Returns true when this is a new peer key (ours should be re-broadcast).
   */
  async acceptPeerKey(peerPublicKey: string): Promise<boolean> {
    if (this.destroyed || !this.keyPair) return false;
    const changed = peerPublicKey !== this.peerPublicKey;
    const sharedKey = await deriveSharedKey(
      this.keyPair.privateKey,
      peerPublicKey,
      this.sessionId
    );
    if (this.destroyed) return false;
    this.peerPublicKey = peerPublicKey;
    this.sharedKey = sharedKey;
    return changed;
  }

  async safetyNumber(): Promise<SafetyNumber | null> {
    if (!this.keyPair || !this.peerPublicKey || this.destroyed) return null;
    return generateSafetyNumber(this.keyPair.rawPublicKey, this.peerPublicKey);
  }

  async encrypt(payload: WhisperPlaintext): Promise<EncryptedPayload | null> {
    if (!this.sharedKey || this.destroyed) return null;
    return encryptPayload(JSON.stringify(payload), this.sharedKey);
  }

  async decrypt(payload: EncryptedPayload): Promise<WhisperPlaintext | null> {
    if (!this.sharedKey || this.destroyed) return null;
    const plaintext = await decryptPayload(payload.ciphertext, payload.iv, this.sharedKey);
    if (plaintext === DECRYPTION_FAILED) return null;
    try {
      return JSON.parse(plaintext) as WhisperPlaintext;
    } catch {
      return null;
    }
  }

  /** Zero the session: drop keys, peer data and mark the cipher dead. */
  destroy(): void {
    this.destroyed = true;
    this.keyPair = null;
    this.sharedKey = null;
    this.peerPublicKey = null;
  }
}
