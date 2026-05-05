import { describe, it, expect, beforeEach } from "vitest";
import {
  generateReclaimToken,
  setReclaimToken,
  getReclaimToken,
} from "../utils/reclaimToken";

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
});
