# Project architecture rules

- Use Firebase Realtime Database for chat and app data, with Firebase Anonymous Auth for username-only chat sessions; keep moderator email/password identity separate because ordinary chat accounts must remain anonymous.
- Preserve the existing database during migration and keep the source available until record comparisons and user-facing flows are verified, because the user requires a no-loss cutover.
- Keep Firebase service-account credentials in backend secrets only; browser code may use only the Firebase web configuration because service-account keys grant full project access.
- Use one Firebase Messaging service worker for background notifications and keep it separate from app-shell caching because push delivery must work when the page is closed.