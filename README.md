# Julia

**Prompt:**
Build a **modern, secure, and anonymous chat web app** called **Julia** using **Next.js 14** (frontend) and **Firebase** (backend: Firestore, Authentication, Storage, Cloud Functions).

---

### 🔹 Core Idea

Julia is an **anonymous chat platform** for open and supportive conversations.
Users join with a **nickname**, not a real name.
Chats are **temporary** (expire in 3 days).
The UI and experience should feel close to **WhatsApp**, but with privacy and community safety first.

---

### 🧱 Tech Stack

* **Frontend:** Next.js 14 (App Router) + TailwindCSS + Framer Motion
* **Backend:** Firebase (Firestore, Auth, Storage, Cloud Functions)
* **Hosting:** Firebase Hosting or Vercel
* **Realtime updates:** Firestore snapshot listeners
* **Security:** Firestore Rules + Cloud Functions moderation

---

### 🔐 Security & Anonymity

1. **Anonymous Authentication:**

   * Use Firebase’s `signInAnonymously()` to generate unique user IDs.
   * Store nickname + UID in Firestore.
   * Each nickname is locked to its UID permanently.

2. **Nickname Lock:**

   * Save each active nickname in `/active_nicknames/{nickname}`.
   * When a user tries to use a nickname that already exists, reject it.
   * Keep nickname entries (and their recovery key) permanently — only chat messages expire after 3 days.
   * Prevent anyone from logging in using someone else’s name.

3. **Secure Rules:**

   * Only allow users to write messages with their own UID.
   * Users can only edit or delete their own messages.
   * Add rate limiting to prevent spam.

4. **Profanity Filter:**

   * Cloud Function checks messages before saving.
   * Replace offensive words with “***”.
   * Optionally auto-delete extreme violations or ban that UID.

5. **Data Cleanup:**

   * Messages auto-expire after 3 days using Firestore TTL.
   * Nickname locks also expire after 3 days.

---

### 🧠 User Flow

#### 1. Landing Page

* Welcome card with **Community Guidelines** and **Start Chatting** button.
* User enters a nickname.
* Validate nickname (check Firestore active_nicknames).
* Sign in anonymously, save nickname + UID to Firestore.
* Redirect to **Room Selection**.

#### 2. Room Selection Page

* Grid of chat room cards:

  * 💬 Open & Random
  * 🧠 Mental Health & Emotions
  * 💝 Relationships & Social Life
  * 🌈 Identity & Belonging
  * 🌱 Healing & Recovery
  * 📚 Youth & Student Life
  * ✨ Positive Vibes Only
* Top-right: Settings icon

  * Change nickname (with validation)
  * Logout (sign out + clear session)
  * Theme toggle
  * View guidelines

#### 3. Chat Room Page (WhatsApp Style)

* Compact chat bubbles like WhatsApp group chats.
* Message top line: **Nickname + Date** (same row).
* Message bottom: timestamp + reactions row.
* Replied messages have subtle contrasting background.
* Mentions (`@nickname`) highlighted with color.
* Slide-to-reply gesture on mobile.
* Long-press or hover: Reply, React, Report, Copy, Delete.
* Reactions shown under message (emoji with count).
* Auto-scroll to bottom for new messages.
* “Typing…” indicator.
* “Online users” counter at top.

#### 4. Message Lifecycle

* When message sent: `status: "sent"`.
* When delivered to others: `status: "delivered"`.
* Read receipts optional (double-tick style).
* Auto-delete after 3 days.

---

### 🧩 Firestore Data Structure

```js
users: {
  uid: {
    nickname: "SilentSoul",
    createdAt: timestamp,
    expiresAt: timestamp(3 days later)
  }
}

active_nicknames: {
  "SilentSoul": {
    uid: "abcd1234",
    expiresAt: timestamp
  }
}

rooms: {
  roomId: {
    name: "Open & Random",
    messages: {
      messageId: {
        text: "Hello world",
        senderUid: "abcd1234",
        nickname: "SilentSoul",
        timestamp: serverTimestamp(),
        expiresAt: timestamp(3 days later),
        replyTo: "messageId",
        reactions: { "❤️": ["abcd1234", "efgh5678"] },
        mentions: ["KindSoul"],
        moderated: false
      }
    }
  }
}
```

---

### ⚙️ Core Features

| Feature                    | Description                                       |
| -------------------------- | ------------------------------------------------- |
| **Realtime chat**          | Firestore snapshot updates                        |
| **Anonymous unique users** | Firebase Anonymous Auth + nickname lock           |
| **Nickname expiration**    | 3-day TTL                                         |
| **Profanity filter**       | Cloud Function sanitization                       |
| **Message reactions**      | Store emoji → UID arrays                          |
| **Reply to message**       | Slide or long press to reply, show quoted preview |
| **Mentions**               | Highlight @nickname and notify mentioned users    |
| **Community guidelines**   | Shown before joining, visible in settings         |
| **Settings panel**         | Change nickname, theme, logout                    |
| **Data cleanup**           | Auto delete after 3 days                          |
| **Typing indicator**       | Realtime typing flag                              |
| **Compact design**         | Small bubbles, same-line nickname/date            |
| **Modern UI**              | Tailwind + Framer Motion transitions              |

---

### 🎨 UI Design

* Minimal neutral color palette, focus on chat readability.
* Rounded message bubbles with shadows.
* Light/dark mode.
* Smooth animations for message entry and reaction menus.
* Use Framer Motion for slide-to-reply and fade transitions.

---

### 🧰 Deployment

* Host frontend on **Vercel** or **Firebase Hosting**.
* Use **Cloud Functions** for message filtering, auto-deletion, and nickname cleanup.
* Enable **Firestore TTL** on `expiresAt` for messages and nickname docs.

---

### 💡 Extra Enhancements

* Add optional **push notifications** for replies or mentions.
* Track **online users per room** via presence system.

---

This prompt covers **security, anonymity, UX, and real-time behavior**.
If followed as written, no user can impersonate another, data will stay clean, and the chat will feel polished and trustworthy.

---

Use cloud for storage, for the messaging should be like WhatsApp, edit, reaction, the user should not be able to login to another person's anonymous account.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://juliahali.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/d7245844-1df9-4a8f-be07-0e057afb1271).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
