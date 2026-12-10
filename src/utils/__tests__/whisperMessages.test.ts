import { describe, it, expect } from "vitest";
import {
  appendWhisperMessage,
  receiveWhisperMessage,
  type WhisperMessage,
} from "@/utils/whisperMessages";

const msg = (over: Partial<WhisperMessage> = {}): WhisperMessage => ({
  id: "m1",
  text: "hello",
  nickname: "alice",
  senderId: "alice-id",
  timestamp: new Date().toISOString(),
  ...over,
});

describe("whisper message merging", () => {
  const participants = ["alice-id", "bob-id"];

  it("appends a local message once", () => {
    const first = appendWhisperMessage([], msg());
    expect(first).toHaveLength(1);
    expect(appendWhisperMessage(first, msg())).toBe(first);
  });

  it("ignores the sender's own broadcast echo", () => {
    const optimistic = [msg({ id: "local-1", senderId: "bob-id" })];
    const result = receiveWhisperMessage(
      optimistic,
      msg({ id: "local-1", senderId: "bob-id" }),
      "bob-id",
      participants
    );
    expect(result).toBe(optimistic);
    expect(result).toHaveLength(1);
  });

  it("adds the other participant's message once even if broadcast repeats", () => {
    const incoming = msg({ id: "b-1", senderId: "alice-id" });
    const once = receiveWhisperMessage([], incoming, "bob-id", participants);
    const twice = receiveWhisperMessage(once, incoming, "bob-id", participants);
    expect(once).toHaveLength(1);
    expect(twice).toBe(once);
  });

  it("rejects messages from a third party", () => {
    const result = receiveWhisperMessage(
      [],
      msg({ id: "x-1", senderId: "eve-id" }),
      "bob-id",
      participants
    );
    expect(result).toHaveLength(0);
  });

  it("ignores malformed payloads", () => {
    expect(receiveWhisperMessage([], null, "bob-id", participants)).toHaveLength(0);
    expect(
      receiveWhisperMessage([], { id: "", senderId: "" } as WhisperMessage, "bob-id", participants)
    ).toHaveLength(0);
  });
});
