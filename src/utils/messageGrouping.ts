export type GroupPosition = "single" | "first" | "middle" | "last";

const DEFAULT_GAP_MS = 5 * 60 * 1000;

const toTime = (value: string | number): number =>
  typeof value === "number" ? value : new Date(value).getTime();

/**
 * Work out where a message sits inside a run of consecutive messages from the
 * same sender, so bubbles can flatten their inner corners like WhatsApp/iOS.
 */
export const getGroupPosition = <T>(
  items: T[],
  index: number,
  getSender: (item: T) => string,
  getTime: (item: T) => string | number,
  maxGapMs: number = DEFAULT_GAP_MS
): GroupPosition => {
  const current = items[index];
  if (!current) return "single";

  const sender = getSender(current);
  const time = toTime(getTime(current));

  const prev = items[index - 1];
  const next = items[index + 1];

  const samePrev =
    !!prev &&
    getSender(prev) === sender &&
    Math.abs(time - toTime(getTime(prev))) <= maxGapMs;

  const sameNext =
    !!next &&
    getSender(next) === sender &&
    Math.abs(toTime(getTime(next)) - time) <= maxGapMs;

  if (samePrev && sameNext) return "middle";
  if (samePrev) return "last";
  if (sameNext) return "first";
  return "single";
};
