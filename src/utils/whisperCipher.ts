import {
  computeSafetyNumber,
  createKeyPair,
  decryptPayload,
  deriveSharedKey,
  encryptPayload,
  type E2EEKeyPair,
  type EncryptedPayload,
  type SafetyNumber,
} from "@/utils/e2ee";
import type { WhisperPlaintext } from "@/utils/whisperMessages";

const canonicalJwk = (jwk: JsonWebKey): string =>
  JSON.stringify({ crv: jwk.crv, kty: jwk.kty, x: jwk.x, y: jwk.y });

/**
 * One ephemeral cipher per Whisper session. The private key never leaves this
 * object, and `destroy()` drops every reference so a panic exit can wipe it.
 */
export class WhisperCipher {
  private keyPair: E2EEKeyPair | null = null;
  private sharedKey: CryptoKey | null = null;
  private peerJwk: JsonWebKey | null = null;
  private peerThumbprint: string | null = null;
  private destroyed = false;

  get ready(): boolean {
    return !this.destroyed && this.sharedKey !== null;
  }

  /** Generate the ephemeral keypair and return our public JWK to broadcast. */
  async init(): Promise<JsonWebKey | null> {
    if (this.destroyed) return null;
    const keyPair = await createKeyPair();
    // The session may have been wiped while the keypair was being generated.
    if (this.destroyed) return null;
    this.keyPair = keyPair;
    return keyPair.publicJwk;
  }

  /**
   * Derive the shared AES key from the peer's public key.
   * Returns true when this is a new peer key (ours should be re-broadcast).
   */
  async acceptPeerKey(jwk: JsonWebKey): Promise<boolean> {
    if (this.destroyed || !this.keyPair) return false;
    const thumbprint = canonicalJwk(jwk);
    const changed = thumbprint !== this.peerThumbprint;
    const sharedKey = await deriveSharedKey(this.keyPair, jwk);
    if (this.destroyed) return false;
    this.peerJwk = jwk;
    this.peerThumbprint = thumbprint;
    this.sharedKey = sharedKey;
    return changed;
  }

  async safetyNumber(): Promise<SafetyNumber | null> {
    if (!this.keyPair || !this.peerJwk || this.destroyed) return null;
    return computeSafetyNumber(this.keyPair.publicJwk, this.peerJwk);
  }

  async encrypt(payload: WhisperPlaintext): Promise<EncryptedPayload | null> {
    if (!this.sharedKey || this.destroyed) return null;
    return encryptPayload(this.sharedKey, payload);
  }

  async decrypt(payload: EncryptedPayload): Promise<WhisperPlaintext | null> {
    if (!this.sharedKey || this.destroyed) return null;
    return decryptPayload<WhisperPlaintext>(this.sharedKey, payload);
  }

  /** Zero the session: drop keys, peer data and mark the cipher dead. */
  destroy(): void {
    this.destroyed = true;
    this.keyPair = null;
    this.sharedKey = null;
    this.peerJwk = null;
    this.peerThumbprint = null;
  }
}
