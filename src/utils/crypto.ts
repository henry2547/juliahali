/**
 * Web Crypto primitives for zero-knowledge Whisper DMs.
 *
 * Everything runs on the browser-native `crypto.subtle` — no third-party
 * crypto libraries:
 *
 * - Ephemeral ECDH keypair (P-256), generated per session and never persisted.
 * - HKDF-SHA256 derives a shared AES-GCM-256 key, salted with the session id
 *   (the DM request UUID) and tagged with `julia-whisper-e2ee`.
 * - Every payload gets a fresh cryptographically random 12-byte IV.
 * - Private keys stay in memory only: they are re-imported as non-extractable
 *   CryptoKeys, and dropping the references is the strongest wipe script has.
 *
 * Public keys travel as base64 raw P-256 points; only public keys, ciphertexts
 * and IVs ever leave the device.
 */

const CURVE = "P-256" as const;
const ECDH_ALG = { name: "ECDH", namedCurve: CURVE } as const;
const HKDF_INFO = "julia-whisper-e2ee";
/** Fallback salt for callers without a session id; both peers must match. */
const DEFAULT_HKDF_SALT = "julia-whisper-hkdf-v1";
const IV_BYTES = 12;
const PUBLIC_KEY_BYTES = 65; // uncompressed P-256 point

export const DECRYPTION_FAILED = "[Decryption failed — key mismatch]";

export interface ECDHKeyPair {
  publicKey: CryptoKey;
  /** Non-extractable: its raw bytes can never be read back out. */
  privateKey: CryptoKey;
  /** Base64 raw (uncompressed) public point — safe to broadcast. */
  rawPublicKey: string;
}

export interface EncryptedPayload {
  ciphertext: string;
  iv: string;
}

export interface SafetyNumber {
  /** Six digits, grouped as "123 456". */
  code: string;
  /** Four emoji derived from the same digest. */
  emojis: string[];
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

const encode = (value: string): Uint8Array => textEncoder.encode(value);

/** TS's DOM lib wants ArrayBuffer-backed views; our byte arrays qualify. */
const asBuffer = (bytes: Uint8Array): BufferSource => bytes as unknown as BufferSource;

const bytesToBase64 = (buffer: ArrayBuffer | Uint8Array): string => {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
};

const base64ToBytes = (value: string): Uint8Array => {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
};

/**
 * Generate an ephemeral ECDH P-256 keypair. The exported private JWK is
 * re-imported as non-extractable and then dropped, so no readable private
 * material survives the call.
 */
export const generateECDHKeyPair = async (): Promise<ECDHKeyPair> => {
  const generated = await crypto.subtle.generateKey(ECDH_ALG, true, ["deriveBits"]);
  const rawPublicKey = bytesToBase64(await crypto.subtle.exportKey("raw", generated.publicKey));
  const privateJwk = await crypto.subtle.exportKey("jwk", generated.privateKey);

  const privateKey = await crypto.subtle.importKey("jwk", privateJwk, ECDH_ALG, false, [
    "deriveBits",
  ]);
  privateJwk.d = undefined;

  return { publicKey: generated.publicKey, privateKey, rawPublicKey };
};

const importPeerPublicKey = async (rawPublicKey: string): Promise<CryptoKey> => {
  let bytes: Uint8Array;
  try {
    bytes = base64ToBytes(rawPublicKey);
  } catch {
    throw new Error("Unsupported public key");
  }
  if (bytes.length !== PUBLIC_KEY_BYTES) throw new Error("Unsupported public key");
  return crypto.subtle.importKey("raw", asBuffer(bytes), ECDH_ALG, false, []);
};

/**
 * ECDH → HKDF-SHA256 → AES-GCM-256.
 *
 * `salt` should be a deterministic, shared value such as the room/DM id; both
 * peers must pass the same one. The info tag names the protocol.
 */
export const deriveSharedKey = async (
  localPrivateKey: CryptoKey,
  peerPublicKeyRaw: string,
  salt: string = DEFAULT_HKDF_SALT
): Promise<CryptoKey> => {
  const peerPublicKey = await importPeerPublicKey(peerPublicKeyRaw);
  const sharedBits = await crypto.subtle.deriveBits(
    { name: "ECDH", public: peerPublicKey },
    localPrivateKey,
    256
  );

  const hkdfKey = await crypto.subtle.importKey("raw", sharedBits, "HKDF", false, ["deriveKey"]);

  return crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: asBuffer(encode(salt)),
      info: asBuffer(encode(HKDF_INFO)),
    },
    hkdfKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
};

/** AES-GCM-256 with a fresh 12-byte IV per message. */
export const encryptPayload = async (
  text: string,
  key: CryptoKey
): Promise<EncryptedPayload> => {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: asBuffer(iv) },
    key,
    asBuffer(encode(text))
  );
  return { ciphertext: bytesToBase64(ciphertext), iv: bytesToBase64(iv) };
};

/**
 * Decrypt a payload. A wrong key or tampered ciphertext resolves to a readable
 * placeholder instead of throwing, so the session keeps running.
 */
export const decryptPayload = async (
  ciphertext: string,
  iv: string,
  key: CryptoKey
): Promise<string> => {
  try {
    const ivBytes = base64ToBytes(iv);
    if (ivBytes.length !== IV_BYTES) return DECRYPTION_FAILED;
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: asBuffer(ivBytes) },
      key,
      asBuffer(base64ToBytes(ciphertext))
    );
    return textDecoder.decode(plaintext);
  } catch {
    return DECRYPTION_FAILED;
  }
};

const SAFETY_EMOJIS = [
  "🦊", "🌿", "🔷", "🍋", "🌙", "🪐", "🔥", "🌊",
  "🦋", "🍀", "🎧", "🧊", "🌻", "🕯️", "🐢", "⚡",
];

const fingerprintDigest = async (keyA: string, keyB: string): Promise<Uint8Array> => {
  // Sorting makes the fingerprint symmetric: both peers hash the same order.
  const ordered = [keyA, keyB].sort();
  const digest = await crypto.subtle.digest(
    "SHA-256",
    asBuffer(encode(`${ordered[0]}|${ordered[1]}`))
  );
  return new Uint8Array(digest);
};

/**
 * Deterministic 6-digit fingerprint of two public keys, grouped "123 456".
 * Both peers compute the same value and compare it out of band.
 */
export const generateFingerprint = async (keyA: string, keyB: string): Promise<string> =>
  (await generateSafetyNumber(keyA, keyB)).code;

/** Same digest as `generateFingerprint`, plus four verification emoji. */
export const generateSafetyNumber = async (
  keyA: string,
  keyB: string
): Promise<SafetyNumber> => {
  const bytes = await fingerprintDigest(keyA, keyB);
  const value = ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0;
  const digits = (value % 1_000_000).toString().padStart(6, "0");

  return {
    code: `${digits.slice(0, 3)} ${digits.slice(3)}`,
    emojis: Array.from(bytes.slice(4, 8), (b) => SAFETY_EMOJIS[b % SAFETY_EMOJIS.length]),
  };
};

/* ------------------------------------------------------------------ */
/* Zero-persistence session registry / panic wipe                      */
/* ------------------------------------------------------------------ */

type WipeHandler = () => void;
const liveSessions = new Map<string, WipeHandler>();

/** Register a session whose key material must be destroyed on exit/panic. */
export const registerCryptoSession = (id: string, wipe: WipeHandler): (() => void) => {
  liveSessions.set(id, wipe);
  return () => liveSessions.delete(id);
};

/**
 * Drop every reference to a session's key material. Web Crypto keys are
 * non-extractable, so releasing the references (and clearing cached state) is
 * the strongest wipe available to script; the browser then frees the key.
 * Call with no id to purge all live sessions (panic / Quick Exit).
 */
export const purgeCryptoSession = (id?: string): void => {
  if (id) {
    const wipe = liveSessions.get(id);
    liveSessions.delete(id);
    try {
      wipe?.();
    } catch {
      // keep going — the reference is already dropped
    }
    return;
  }

  liveSessions.forEach((wipe) => {
    try {
      wipe();
    } catch {
      // keep wiping the rest
    }
  });
  liveSessions.clear();
};
