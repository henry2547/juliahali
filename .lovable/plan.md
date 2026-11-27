# Finish Notifications and Chat Polish; Prepare Firebase Migration

## User-facing changes
- Complete per-user settings for desktop message alerts, whisper updates, and Firebase push.
- Enable background Firebase notifications with a clear enable/status flow and message details.
- Prevent the whisper sender's own live broadcast from duplicating their locally shown message.
- Show Julia's logo for all default avatars.
- Keep quoted-message previews inside the screen and make them jump to the original message.

## Firebase data migration
- Map the current accounts, rooms, messages, moderation, bookmarks, and ephemeral whisper behavior to a Firebase RTDB design.
- Keep the existing data service active until the user confirms whether to preserve or leave behind existing records and the RTDB target is confirmed.
- Do not delete or cut over live data as part of the notification/chat-polish changes.

## Technical approach
- Reuse the existing notification preference and push-token tables and the already linked Firebase Messaging connection.
- Use a Firebase Messaging service worker for background delivery, with browser permission requested from a user action and preview-safe handling.
- Deliver push messages from server-side code only; never expose connector credentials in browser code.
- Add focused tests for whisper echo de-duplication and any new notification preference logic.
- Verify the relevant app flows, project diagnostics, and existing tests before completion.