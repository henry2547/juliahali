import { describe, it, expect } from "vitest";
import {
  mergeIncomingMessage,
  replaceOptimisticMessage,
  type MergeableMessage,
} from "@/utils/messageMerge";

interface Row extends MergeableMessage {
  created_at: string;
}

const row = (over: Partial<Row> = {}): Row => ({
  id: "real-1",
  user_id: "u1",
  text: "hello",
  created_at: new Date().toISOString(),
  ...over,
});

describe("message merging (no duplicate sends)", () => {
  it("does not add the same realtime row twice", () => {
    const first = mergeIncomingMessage<Row>([], row());
    const second = mergeIncomingMessage(first, row());
    expect(first).toHaveLength(1);
    expect(second).toBe(first);
  });

  it("replaces the sender's optimistic bubble instead of duplicating it", () => {
    const optimistic = [row({ id: "temp-1" })];
    const merged = mergeIncomingMessage(optimistic, row());
    expect(merged).toHaveLength(1);
    expect(merged[0].id).toBe("real-1");
  });

  it("does not steal another user's optimistic bubble", () => {
    const optimistic = [row({ id: "temp-2", user_id: "u2", text: "different" })];
    const merged = mergeIncomingMessage(optimistic, row());
    expect(merged).toHaveLength(2);
    expect(merged[0].id).toBe("temp-2");
  });

  it("replaces the optimistic bubble with the insert response", () => {
    const optimistic = [row({ id: "temp-1" })];
    const replaced = replaceOptimisticMessage(optimistic, "temp-1", row());
    expect(replaced).toHaveLength(1);
    expect(replaced[0].id).toBe("real-1");
  });

  it("drops the optimistic bubble when the realtime echo already arrived", () => {
    const state = [row({ id: "temp-1" }), row()];
    const replaced = replaceOptimisticMessage(state, "temp-1", row());
    expect(replaced).toHaveLength(1);
    expect(replaced[0].id).toBe("real-1");
  });

  it("appends the insert response when the optimistic bubble is already gone", () => {
    const replaced = replaceOptimisticMessage<Row>([], "temp-1", row());
    expect(replaced).toHaveLength(1);
    expect(replaced[0].id).toBe("real-1");
  });
});
