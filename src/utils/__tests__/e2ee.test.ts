import { beforeAll, describe, expect, it } from "vitest";
import { webcrypto } from "node:crypto";
import {
  computeSafetyNumber,
  createKeyPair,
  decryptPayload,
  deriveSharedKey,
  encryptPayload,
} from "@/utils/e2ee";
import { WhisperCipher } from "@/utils/whisperCipher";

beforeAll(() => {
  // jsdom does not always expose Web Crypto's subtle interface.
  if (!globalThis.crypto?.subtle) {
    Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  }
});

describe("Whisper E2EE", () => {
  it("derives the same AES key on both sides and round-trips a payload", async () => {
    const alice = await createKeyPair();
    const bob = await createKeyPair();

    const aliceKey = await deriveSharedKey(alice, bob.publicJwk);
    const bobKey = await deriveSharedKey(bob, alice.publicJwk);

    const encrypted = await encryptPayload(aliceKey, { text: "only us", replyTo: null });
    const decrypted = await decryptPayload<{ text: string; replyTo: null }>(bobKey, encrypted);

    expect(decrypted).toEqual({ text: "only us", replyTo: null });
  });

  it("uses a unique 12-byte IV for every message", async () => {
    const alice = await createKeyPair();
    const bob = await createKeyPair();
    const key = await deriveSharedKey(alice, bob.publicJwk);

    const first = await encryptPayload(key, { text: "same" });
    const second = await encryptPayload(key, { text: "same" });

    expect(first.iv).not.toBe(second.iv);
    expect(atob(first.iv)).toHaveLength(12);
    expect(first.ciphertext).not.toBe(second.ciphertext);
  });

  it("rejects a payload decrypted with the wrong key or tampered ciphertext", async () => {
    const alice = await createKeyPair();
    const bob = await createKeyPair();
    const mallory = await createKeyPair();

    const aliceKey = await deriveSharedKey(alice, bob.publicJwk);
    const malloryKey = await deriveSharedKey(mallory, bob.publicJwk);
    const encrypted = await encryptPayload(aliceKey, { text: "secret" });

    expect(await decryptPayload(malloryKey, encrypted)).toBeNull();

    const bytes = atob(encrypted.ciphertext).split("");
    bytes[0] = String.fromCharCode(bytes[0].charCodeAt(0) ^ 0xff);
    const tampered = { ...encrypted, ciphertext: btoa(bytes.join("")) };
    const bobKey = await deriveSharedKey(bob, alice.publicJwk);
    expect(await decryptPayload(bobKey, tampered)).toBeNull();
  });

  it("computes a symmetric 6-digit + 4-emoji safety number", async () => {
    const alice = await createKeyPair();
    const bob = await createKeyPair();

    const fromAlice = await computeSafetyNumber(alice.publicJwk, bob.publicJwk);
    const fromBob = await computeSafetyNumber(bob.publicJwk, alice.publicJwk);

    expect(fromAlice).toEqual(fromBob);
    expect(fromAlice.code).toMatch(/^\d{3} \d{3}$/);
    expect(fromAlice.emojis).toHaveLength(4);
  });

  it("never exposes plaintext on the wire and dies on destroy", async () => {
    const alice = new WhisperCipher();
    const bob = new WhisperCipher();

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
});
