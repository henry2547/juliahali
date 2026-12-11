import { beforeAll, describe, expect, it, vi } from "vitest";
import { webcrypto } from "node:crypto";
import {
  DECRYPTION_FAILED,
  decryptPayload,
  deriveSharedKey,
  encryptPayload,
  generateECDHKeyPair,
  generateFingerprint,
  generateSafetyNumber,
  purgeCryptoSession,
  registerCryptoSession,
} from "@/utils/crypto";
import { WhisperCipher } from "@/utils/whisperCipher";

beforeAll(() => {
  // jsdom does not always expose Web Crypto's subtle interface.
  if (!globalThis.crypto?.subtle) {
    Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  }
});

const SESSION_ID = "dm-request-123";

describe("Whisper E2EE (Web Crypto)", () => {
  it("generates an ephemeral ECDH P-256 keypair with a 65-byte raw public key", async () => {
    const keyPair = await generateECDHKeyPair();

    expect(keyPair.publicKey.type).toBe("public");
    expect(keyPair.privateKey.type).toBe("private");
    expect(keyPair.privateKey.extractable).toBe(false);
    expect(atob(keyPair.rawPublicKey)).toHaveLength(65);
  });

  it("derives the same AES key on both sides and round-trips text", async () => {
    const alice = await generateECDHKeyPair();
    const bob = await generateECDHKeyPair();

    const aliceKey = await deriveSharedKey(alice.privateKey, bob.rawPublicKey, SESSION_ID);
    const bobKey = await deriveSharedKey(bob.privateKey, alice.rawPublicKey, SESSION_ID);

    const encrypted = await encryptPayload("only us", aliceKey);
    expect(await decryptPayload(encrypted.ciphertext, encrypted.iv, bobKey)).toBe("only us");
  });

  it("binds the key to the session id", async () => {
    const alice = await generateECDHKeyPair();
    const bob = await generateECDHKeyPair();

    const aliceKey = await deriveSharedKey(alice.privateKey, bob.rawPublicKey, "room-a");
    const bobKey = await deriveSharedKey(bob.privateKey, alice.rawPublicKey, "room-b");
    const encrypted = await encryptPayload("wrong room", aliceKey);

    expect(await decryptPayload(encrypted.ciphertext, encrypted.iv, bobKey)).toBe(
      DECRYPTION_FAILED
    );
  });

  it("uses a unique 12-byte IV for every message", async () => {
    const alice = await generateECDHKeyPair();
    const bob = await generateECDHKeyPair();
    const key = await deriveSharedKey(alice.privateKey, bob.rawPublicKey, SESSION_ID);

    const first = await encryptPayload("same", key);
    const second = await encryptPayload("same", key);

    expect(first.iv).not.toBe(second.iv);
    expect(atob(first.iv)).toHaveLength(12);
    expect(first.ciphertext).not.toBe(second.ciphertext);
  });

  it("falls back gracefully on a wrong key or tampered ciphertext", async () => {
    const alice = await generateECDHKeyPair();
    const bob = await generateECDHKeyPair();
    const mallory = await generateECDHKeyPair();

    const aliceKey = await deriveSharedKey(alice.privateKey, bob.rawPublicKey, SESSION_ID);
    const malloryKey = await deriveSharedKey(mallory.privateKey, bob.rawPublicKey, SESSION_ID);
    const encrypted = await encryptPayload("secret", aliceKey);

    expect(await decryptPayload(encrypted.ciphertext, encrypted.iv, malloryKey)).toBe(
      DECRYPTION_FAILED
    );

    const bytes = atob(encrypted.ciphertext).split("");
    bytes[0] = String.fromCharCode(bytes[0].charCodeAt(0) ^ 0xff);
    const tampered = btoa(bytes.join(""));
    const bobKey = await deriveSharedKey(bob.privateKey, alice.rawPublicKey, SESSION_ID);
    expect(await decryptPayload(tampered, encrypted.iv, bobKey)).toBe(DECRYPTION_FAILED);
  });

  it("computes a symmetric 6-digit fingerprint and 4-emoji safety number", async () => {
    const alice = await generateECDHKeyPair();
    const bob = await generateECDHKeyPair();

    const fromAlice = await generateFingerprint(alice.rawPublicKey, bob.rawPublicKey);
    const fromBob = await generateFingerprint(bob.rawPublicKey, alice.rawPublicKey);

    expect(fromAlice).toBe(fromBob);
    expect(fromAlice).toMatch(/^\d{3} \d{3}$/);

    const safety = await generateSafetyNumber(alice.rawPublicKey, bob.rawPublicKey);
    expect(safety.code).toBe(fromAlice);
    expect(safety.emojis).toHaveLength(4);
  });

  it("encrypts a whisper end to end and dies on destroy", async () => {
    const alice = new WhisperCipher(SESSION_ID);
    const bob = new WhisperCipher(SESSION_ID);

    const alicePublic = await alice.init();
    const bobPublic = await bob.init();
    await alice.acceptPeerKey(bobPublic!);
    await bob.acceptPeerKey(alicePublic!);

    const envelope = await alice.encrypt({ text: "top secret", replyTo: "m1" });
    expect(envelope).not.toBeNull();
    expect(JSON.stringify(envelope)).not.toContain("top secret");
    expect(await bob.decrypt(envelope!)).toEqual({ text: "top secret", replyTo: "m1" });

    alice.destroy();
    expect(alice.ready).toBe(false);
    expect(await alice.encrypt({ text: "after wipe" })).toBeNull();
  });

  it("cannot decrypt a whisper opened under a different session id", async () => {
    const alice = new WhisperCipher("session-a");
    const bob = new WhisperCipher("session-b");

    const alicePublic = await alice.init();
    const bobPublic = await bob.init();
    await alice.acceptPeerKey(bobPublic!);
    await bob.acceptPeerKey(alicePublic!);

    const envelope = await alice.encrypt({ text: "wrong room" });
    expect(await bob.decrypt(envelope!)).toBeNull();
  });

  it("purges registered crypto sessions on panic", () => {
    const first = vi.fn();
    const second = vi.fn();
    registerCryptoSession("one", first);
    registerCryptoSession("two", second);

    purgeCryptoSession();
    expect(first).toHaveBeenCalledOnce();
    expect(second).toHaveBeenCalledOnce();

    // Purging again is a no-op: handlers were dropped.
    purgeCryptoSession();
    expect(first).toHaveBeenCalledOnce();
  });
});
