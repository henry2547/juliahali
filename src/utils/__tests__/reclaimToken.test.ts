import { describe, it, expect, beforeEach } from "vitest";
import {
  generateReclaimToken,
  setReclaimToken,
  getReclaimToken,
  hashReclaimKey,
  normalizeReclaimKey,
  isValidReclaimKey,
  formatReclaimKey,
} from "@/utils/reclaimToken";

describe("reclaimToken", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("generates a 64-char hex token", () => {
    const t = generateReclaimToken();
    expect(t).toMatch(/^[0-9a-f]{64}$/);
  });

  it("stores and retrieves a token by lowercased nickname", () => {
    const t = generateReclaimToken();
    setReclaimToken("Alice", t);
    expect(getReclaimToken("alice")).toBe(t);
    expect(getReclaimToken("ALICE")).toBe(t);
  });

  it("returns null for an unknown nickname", () => {
    expect(getReclaimToken("ghost")).toBeNull();
  });

  it("isolates tokens per nickname", () => {
    const a = generateReclaimToken();
    const b = generateReclaimToken();
    setReclaimToken("alice", a);
    setReclaimToken("bob", b);
    expect(getReclaimToken("alice")).toBe(a);
    expect(getReclaimToken("bob")).toBe(b);
    expect(a).not.toBe(b);
  });

  it("hashes a key to the SHA-256 hex the server stores", async () => {
    // Known SHA-256 of "abc" — matches encode(sha256(convert_to('abc','UTF8')),'hex')
    expect(await hashReclaimKey("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
  });

  it("normalizes pasted keys (spaces, dashes, uppercase)", () => {
    const key = generateReclaimToken().toUpperCase();
    const grouped = key.replace(/(.{8})/g, "$1-");
    expect(normalizeReclaimKey(grouped)).toBe(key.toLowerCase());
    expect(isValidReclaimKey(grouped)).toBe(true);
    expect(formatReclaimKey(key)).toHaveLength(64 + 7); // 8 groups + 7 spaces
  });

  it("rejects keys that are not 64 hex characters", () => {
    expect(isValidReclaimKey("")).toBe(false);
    expect(isValidReclaimKey("deadbeef")).toBe(false);
    expect(isValidReclaimKey("z".repeat(64))).toBe(false);
  });
});
