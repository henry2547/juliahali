export interface RoomLatestMessage {
  id: string;
  user_id: string;
  nickname: string;
  text: string;
  created_at: string;
}

export interface RoomActivity {
  /** Most recent message in the room, shown as a WhatsApp-style preview. */
  latest: RoomLatestMessage | null;
  /** Messages from other people the user has not seen yet. */
  unread: number;
}

export interface ActivityMessage extends RoomLatestMessage {
  room_id: string;
}

export const EMPTY_ACTIVITY: RoomActivity = { latest: null, unread: 0 };

/**
 * Folds recent messages (newest first) into per-room activity: the latest
 * message and the count of messages from other people newer than the room's
 * last-read time (falling back to the first visit to the room list).
 */
export const buildRoomActivity = (
  roomIds: string[],
  messages: ActivityMessage[],
  seenAt: Record<string, string>,
  baseline: string,
  currentUserId?: string,
): Record<string, RoomActivity> => {
  const activity: Record<string, RoomActivity> = {};
  roomIds.forEach((id) => {
    activity[id] = { latest: null, unread: 0 };
  });

  messages.forEach((message) => {
    const entry = activity[message.room_id];
    if (!entry) return;
    if (!entry.latest) {
      entry.latest = {
        id: message.id,
        user_id: message.user_id,
        nickname: message.nickname,
        text: message.text,
        created_at: message.created_at,
      };
    }
    const readAt = seenAt[message.room_id] ?? baseline;
    if (currentUserId && message.user_id !== currentUserId && new Date(message.created_at) > new Date(readAt)) {
      entry.unread += 1;
    }
  });

  return activity;
};

export const roomActivityFor = (
  activity: Record<string, RoomActivity>,
  roomId: string,
): RoomActivity => activity[roomId] ?? EMPTY_ACTIVITY;
