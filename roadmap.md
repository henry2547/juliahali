# Roadmap

- [ ] Keep the existing React app and push-notification connection; move app data to Firebase Realtime Database.
- [ ] Preserve username-only anonymous access, enforce unique usernames, and require a one-time transfer code for cross-device recovery.
- [ ] Move room, message, reaction, report, moderation, bookmark, whisper-request, notification-preference, and presence data to realtime Firebase reads and writes.
- [ ] Copy existing records without deleting the current database; verify records and core flows before cutover.
- [ ] Finish notification preferences and background push, prevent duplicate whisper messages, use Julia's default avatar, and fix compact reply previews.
- [ ] Confirm the Firebase database address and secure database rules before enabling cutover.
