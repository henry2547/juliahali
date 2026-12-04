# Roadmap

- [ ] Connect username-only anonymous accounts to Firebase; atomically protect unique names and recover accounts with a one-time transfer code.
- [ ] Make room, message, reaction, report, bookmark, whisper-request, preference, and presence reads/writes use Firebase Realtime Database.
- [ ] Store future Whisper conversations in Firebase with access controls and realtime delivery, as requested.
- [ ] Resolve the final cleanup scope before deleting records; the selected rooms-only outcome conflicts with retaining copied private chats.
- [ ] Copy existing records into Firebase without deleting the source, then verify record counts, identifiers, and core chat flows.
- [ ] Finish per-user notification controls and background Firebase push with room, sender, message snippet, and a direct room link.
- [ ] Fix whisper sender echo duplication, use Julia's logo for default avatars, and make reply previews compact and tappable.
- [ ] Secure Firebase Realtime Database rules and verify reads/writes against the live Firebase project.
