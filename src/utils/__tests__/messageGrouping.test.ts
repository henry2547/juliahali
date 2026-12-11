import { describe, expect, it } from "vitest";
import { getGroupPosition } from "@/utils/messageGrouping";

interface Msg {
  id: string;
  sender: string;
  at: string;
}

const at = (minutes: number) => new Date(Date.UTC(2026, 0, 1, 12, minutes)).toISOString();

const messages: Msg[] = [
  { id: "1", sender: "a", at: at(0) },
  { id: "2", sender: "a", at: at(1) },
  { id: "3", sender: "a", at: at(2) },
  { id: "4", sender: "b", at: at(3) },
  { id: "5", sender: "a", at: at(40) },
];

const group = (index: number) =>
  getGroupPosition(messages, index, (m) => m.sender, (m) => m.at);

describe("getGroupPosition", () => {
  it("flattens inner corners across a run from the same sender", () => {
    expect(group(0)).toBe("first");
    expect(group(1)).toBe("middle");
    expect(group(2)).toBe("last");
  });

  it("starts a new group when the sender changes", () => {
    expect(group(3)).toBe("single");
  });

  it("starts a new group after a long time gap", () => {
    expect(group(4)).toBe("single");
  });

  it("handles a lone message", () => {
    expect(getGroupPosition([messages[0]], 0, (m) => m.sender, (m) => m.at)).toBe("single");
  });
});
