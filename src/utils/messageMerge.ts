export interface MergeableMessage {
  id: string;
  user_id: string;
  text: string;
}

/**
 * Merge a realtime INSERT into the list. The same row can arrive from the
 * insert response and from the realtime subscription, and the sender's
 * optimistic bubble may still be present — all three must collapse into one.
 */
export const mergeIncomingMessage = <T extends MergeableMessage>(
  prev: T[],
  incoming: T
): T[] => {
  if (prev.some((m) => m.id === incoming.id)) return prev;

  const tempIndex = prev.findIndex(
    (m) =>
      m.id.startsWith("temp-") &&
      m.user_id === incoming.user_id &&
      m.text === incoming.text
  );

  if (tempIndex !== -1) {
    const next = [...prev];
    next[tempIndex] = incoming;
    return next;
  }

  return [...prev, incoming];
};

/**
 * Replace the optimistic bubble with the row the database returned. If the
 * realtime echo already landed, drop the optimistic copy instead of adding a
 * second one.
 */
export const replaceOptimisticMessage = <T extends MergeableMessage>(
  prev: T[],
  tempId: string,
  inserted: T
): T[] => {
  const hasInserted = prev.some((m) => m.id === inserted.id);
  const tempIndex = prev.findIndex((m) => m.id === tempId);

  if (tempIndex === -1) {
    return hasInserted ? prev : [...prev, inserted];
  }

  if (hasInserted) {
    return prev.filter((m) => m.id !== tempId);
  }

  const next = [...prev];
  next[tempIndex] = inserted;
  return next;
};
