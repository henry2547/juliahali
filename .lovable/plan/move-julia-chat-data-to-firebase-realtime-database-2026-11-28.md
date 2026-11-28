# Move Julia chat data to Firebase Realtime Database

## User-facing changes
- Keep the current React app and its anonymous, username-only chat experience; chat users will not need passwords.
- Prevent duplicate usernames and add one-time transfer-code recovery when someone changes devices.
- Make rooms, messages, reactions, reports, moderation, bookmarks, whisper requests, notification preferences, and online activity update from Firebase in real time.
- Finish the pending notification controls and background alerts, stop whisper messages from appearing twice, use Julia's logo for default avatars, and keep reply previews compact and tappable.

## Data preservation and cutover
- Copy existing accounts and app records to Firebase; retain the current database unchanged as a fallback.
- Compare record counts and identifiers, then verify sign-in, chat, moderation, bookmarks, and whispers before switching the app to Firebase.
- Do not wipe or abandon existing data as part of this work.

## Technical details
- Keep the existing app framework and Firebase Cloud Messaging connection. Use Firebase anonymous authentication to secure Realtime Database access while preserving username-only sign-in for chat users.
- Claim usernames atomically using a normalized unique key. Cross-device recovery must require a one-time transfer code; username alone must never grant access to an existing account.
- Migrate the current database-backed features together and protect moderator-only actions with database rules; do not make privileged data writable by ordinary users.
- The Firebase Realtime Database URL is still needed. The linked Firebase connection supports push messaging only, so the database must be configured and its rules confirmed before any live cutover.
