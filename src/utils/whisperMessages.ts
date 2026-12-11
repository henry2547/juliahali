export interface WhisperMessage {
  id: string;
  text: string;
  nickname: string;
  senderId: string;
  timestamp: string;
  /** Id of the whisper message this one replies to, if any. */
  replyTo?: string | null;
}

/** What gets encrypted — never broadcast as plaintext. */
export interface WhisperPlaintext {
  text: string;
  replyTo?: string | null;
}

/** Wire format: only ciphertext + IV travel over the channel. */
export interface EncryptedWhisperEnvelope {
  id: string;
  senderId: string;
  nickname: string;
  timestamp: string;
  iv: string;
  ciphertext: string;
}

/** Append a locally sent whisper, never twice. */
export const appendWhisperMessage = (
  prev: WhisperMessage[],
  message: WhisperMessage
): WhisperMessage[] =>
  prev.some((m) => m.id === message.id) ? prev : [...prev, message];

/**
 * Apply a broadcast whisper. Drops the sender's own echo (the message is
 * already shown optimistically), messages from anyone outside the pair, and
 * duplicates — which is what caused whisper senders to see their text twice.
 */
export const receiveWhisperMessage = (
  prev: WhisperMessage[],
  message: WhisperMessage | undefined | null,
  currentUserId: string,
  participants: string[]
): WhisperMessage[] => {
  if (!message?.id || !message.senderId) return prev;
  if (message.senderId === currentUserId) return prev;
  if (!participants.includes(message.senderId)) return prev;
  return appendWhisperMessage(prev, message);
};
