/**
 * Zero-knowledge primitives for Whisper DMs.
 *
 * - Ephemeral ECDH keypair (P-256) generated in the browser for every session.
 * - Shared AES-GCM-256 key derived through HKDF-SHA256, bound to both public keys.
 * - Every payload gets its own cryptographically random 12-byte IV.
 * - Only public keys, ciphertexts and IVs ever leave the device.
 *
 * Nothing here touches Supabase: Whisper payloads travel over the ephemeral
 * Realtime broadcast channel and are never persisted.
 */

const CURVE = "P-256" as const;
const HKDF_SALT = "julia-whisper-hkdf-v1";
const IV_BYTES = 12;
const ECDH_ALG = { name: "ECDH", namedCurve: CURVE } as const;

export interface E2EEKeyPair {
  privateKey: CryptoKey;
  publicKey: CryptoKey;
  publicJwk: JsonWebKey;
}

export interface EncryptedPayload {
  iv: string;
  ciphertext: string;
}

export interface SafetyNumber {
  /** Six digits, grouped as "123 456". */
  code: string;
  /** Four emoji derived from the same digest. */
  emojis: string[];
}

const textEncoder = new TextEncoder();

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

const sha256 = async (data: Uint8Array): Promise<ArrayBuffer> =>
  crypto.subtle.digest("SHA-256", data as unknown as BufferSource);

const toHex = (buffer: ArrayBuffer): string =>
  Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, "0")).join("");

/** Stable string form of a public JWK so both peers hash the same bytes. */
const canonicalJwk = (jwk: JsonWebKey): string =>
  JSON.stringify({ crv: jwk.crv, kty: jwk.kty, x: jwk.x, y: jwk.y });

/**
 * Create an ephemeral ECDH keypair. The private key is re-imported as
 * non-extractable, so its raw bytes can never be read back out of Web Crypto.
 */
export const createKeyPair = async (): Promise<E2EEKeyPair> => {
  const generated = await crypto.subtle.generateKey(ECDH_ALG, true, ["deriveBits"]);
  const publicJwk = await crypto.subtle.exportKey("jwk", generated.publicKey);
  const privateJwk = await crypto.subtle.exportKey("jwk", generated.privateKey);

  const privateKey = await crypto.subtle.importKey("jwk", privateJwk, ECDH_ALG, false, [
    "deriveBits",
  ]);
  // Drop the exported private material immediately.
  privateJwk.d = undefined;

  return { privateKey, publicKey: generated.publicKey, publicJwk };
};

const importPeerPublicKey = async (jwk: JsonWebKey): Promise<CryptoKey> => {
  if (jwk.kty !== "EC" || jwk.crv !== CURVE || !jwk.x || !jwk.y) {
    throw new Error("Unsupported public key");
  }
  return crypto.subtle.importKey(
    "jwk",
    { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y },
    ECDH_ALG,
    false,
    []
  );
};

/** ECDH → HKDF-SHA256 → AES-GCM-256. */
export const deriveSharedKey = async (
  own: E2EEKeyPair,
  peerJwk: JsonWebKey
): Promise<CryptoKey> => {
  const peerPublicKey = await importPeerPublicKey(peerJwk);
  const sharedBits = await crypto.subtle.deriveBits(
    { name: "ECDH", public: peerPublicKey },
    own.privateKey,
    256
  );

  const hkdfKey = await crypto.subtle.importKey("raw", sharedBits, "HKDF", false, ["deriveKey"]);

  // Bind the derived key to both public keys, in a stable order.
  const thumbprints = [canonicalJwk(own.publicJwk), canonicalJwk(peerJwk)]
    .map((value) => value)
    .sort();
  const info = encode(`julia-whisper|${thumbprints[0]}|${thumbprints[1]}`);

  return crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: asBuffer(encode(HKDF_SALT)),
      info: asBuffer(info),
    },
    hkdfKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
};

/** AES-GCM-256 with a fresh 12-byte IV per message. */
export const encryptPayload = async (
  key: CryptoKey,
  payload: unknown
): Promise<EncryptedPayload> => {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const plaintext = encode(JSON.stringify(payload));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv as unknown as BufferSource },
    key,
    plaintext as unknown as BufferSource
  );
  return { iv: bytesToBase64(iv), ciphertext: bytesToBase64(ciphertext) };
};

/** Returns null when the payload was tampered with or the key is wrong. */
export const decryptPayload = async <T>(
  key: CryptoKey,
  payload: EncryptedPayload
): Promise<T | null> => {
  try {
    const iv = base64ToBytes(payload.iv);
    if (iv.length !== IV_BYTES) return null;
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: iv as unknown as BufferSource },
      key,
      base64ToBytes(payload.ciphertext) as unknown as BufferSource
    );
    return JSON.parse(new TextDecoder().decode(plaintext)) as T;
  } catch {
    return null;
  }
};

const SAFETY_EMOJIS = [
  "🦊", "🌿", "🔷", "🍋", "🌙", "🪐", "🔥", "🌊",
  "🦋", "🍀", "🎧", "🧊", "🌻", "🕯️", "🐢", "⚡",
];

/**
 * Deterministic fingerprint of the two public keys: a 6-digit code plus four
 * emoji. Symmetric — both peers compute the same value.
 */
export const computeSafetyNumber = async (
  ownJwk: JsonWebKey,
  peerJwk: JsonWebKey
): Promise<SafetyNumber> => {
  const ordered = [canonicalJwk(ownJwk), canonicalJwk(peerJwk)].sort();
  const digest = await sha256(encode(`${ordered[0]}|${ordered[1]}`));
  const bytes = new Uint8Array(digest);

  const value =
    ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0;
  const digits = (value % 1_000_000).toString().padStart(6, "0");

  return {
    code: `${digits.slice(0, 3)} ${digits.slice(3)}`,
    emojis: Array.from(bytes.slice(4, 8), (b) => SAFETY_EMOJIS[b % SAFETY_EMOJIS.length]),
  };
};

/**
 * Derive a local-vault key from the account's secret reclaim phrase using
 * PBKDF2-SHA256 (210,000 iterations).
 */
export const deriveVaultKey = async (
  passphrase: string,
  salt: Uint8Array,
  iterations = 210_000
): Promise<CryptoKey> => {
  const baseKey = await crypto.subtle.importKey("raw", asBuffer(encode(passphrase)), "PBKDF2", false, [
    "deriveKey",
  ]);
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: salt as unknown as BufferSource,
      iterations,
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
};

/* ------------------------------------------------------------------ */
/* Panic wipe                                                          */
/* ------------------------------------------------------------------ */

type WipeHandler = () => void;
const sessions = new Map<string, WipeHandler>();

/** Register a session whose key material must be destroyed on panic. */
export const registerSession = (id: string, wipe: WipeHandler): (() => void) => {
  sessions.set(id, wipe);
  return () => sessions.delete(id);
};

/**
 * Destroy every live E2EE session. Web Crypto keys are non-extractable, so
 * dropping the references (and clearing cached state) is the strongest wipe
 * available to script; the browser then releases the key material.
 */
export const panicWipeAll = () => {
  sessions.forEach((wipe) => {
    try {
      wipe();
    } catch {
      // keep wiping the rest
    }
  });
  sessions.clear();
};
