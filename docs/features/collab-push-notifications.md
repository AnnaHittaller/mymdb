# Collaborative list push notifications (plan)

**Status:** Planned (not implemented).  
**Scope:** Web Push for **collaborative lists only** — no email, no other notification surfaces in v1.

Parent feature: [`collaborative-lists.md`](./collaborative-lists.md).

## Goal

When someone else changes a shared list, members who opted in get a **system notification** (notification shade / lock screen). The in-app **Recent activity** panel stays the canonical history on the list page (collapsed by default); push is the “you weren’t looking” channel.

## Product rules

| Topic | v1 behavior |
| --- | --- |
| Events | Same types as **Recent activity**, **except** `invite_rotated` (storage-only today). **Delete** is push-only: `deleteCollaborativeList` removes the doc and does not append `list_deleted`. **Transfer and leave** is one mutation that appends two events; push sends **one** combined notification. |
| Copy | **Title** = post-mutation list name (`«{name}»`); on delete, the name from the pre-delete snapshot. **Body** = existing `lists.collab.activity*` strings via `collabActivityMessage`, in the **recipient's** locale. For add/remove, the movie or show title is the TMDB title in that same locale (same lookup as Recent activity). If TMDB has no title, the body keeps the title stored on the event. Push-only keys: second-person “you were removed”, and one combined line for ownership transfer when the former owner also leaves. |
| Recipients | Everyone relevant **except the actor**. On `member_removed`, also notify the **kicked** user (no longer in `memberUids`), with the second-person body. On delete, notify **all members captured before the doc is deleted**. |
| Activity UI | Unchanged: shared feed for all members, **collapsed by default** (`CollabActivityPanel`). Not personalized unread state. Delete still does not appear in the feed. |
| Opt-in | **Off until the user accepts.** Prompt after **join** or **convert** only when `collabPushEnabled` is **absent**. **Profile → Notifications** writes `true` or `false`. Explicit `false` means do not prompt again. |
| Account vs device | **One preference per user** on the user doc. **FCM token per browser**, and a token belongs to **one uid**. New device: preference `true` and `Notification.permission !== "granted"` (or this browser has not registered) → minimal **“Enable on this device”**. The client reads the flag from its own user doc. It does not list server tokens. `POST` is idempotent by token hash. |
| Toggle off | Store `false`. Server **skips all sends** for that uid; **keep tokens** until invalid, logout, “disable on this device”, or permission revoked, so re-enable does not force a new prompt when permission is still granted. |
| Burst traffic | **One push per mutation.** `webpush.notification.tag` = `collab:{sharedListId}`. That tag **replaces** the previous notification for that list; it does not summarize. Rapid separate edits leave only the latest title and body. A mutation that appends two events is already one body, so the second line cannot erase the first. Summaries such as “Anna added 12 titles” stay v2. |
| Icon / badge | Full-color PWA icon in the tray. Android status bar uses a separate monochrome badge (`notification-badge-96.png`). **No** poster art, **no** home-screen number badge, **no** in-app notification inbox in v1. |

### What the user sees on a phone

- **Notification shade / lock screen:** Standard OS notification (icon, title, body). Tap opens the app at the route below.
- **App in foreground:** Debounced **in-app toast** per list (2–5s). `onMessage` does not call `showNotification`.
- **Home-screen icon badge (e.g. red “3”):** **Not** in v1. That needs the Badging API plus an unread model; out of scope unless added later.

### Tap routing

The messaging worker handles `notificationclick`. If a window for this origin is already open, `navigate` that client. Otherwise `openWindow`. `webpush.fcmOptions.link` alone leaves an existing window on the current page.

| Event | Open |
| --- | --- |
| Normal collab events | `/lists/c/{sharedListId}` (absolute HTTPS URL on this origin) |
| `list_deleted`, or list inaccessible after kick | My lists / home; gentle message if list 404s |

### Opt-in UI vs legal

- **Opt-in:** Minimal copy (value + link to legal). Browser permission dialog when user accepts. Skip the prompt when the field is `false`.
- **Legal:** Full detail in `pages/legal.vue` (FCM/Google as processor, device tokens kept while the toggle is off, collab-only scope, lock-screen visibility of list names and titles, iOS PWA caveat). Update legal in the **same change** as the feature.

## Technical architecture

```
Client collab mutation → Nitro Firestore transaction (existing)
    → transaction commits (skip when the write was "unchanged" or the only new event is invite_rotated)
    → await notifyCollabActivity (try/catch after commit)
    → resolve recipients + collabPushEnabled + locale per uid
    → one FCM send per (locale × copy variant); ≤ ~6 recipients
    → prune invalid tokens on FCM errors
```

Netlify freezes the function when the HTTP response ends, so the send is **awaited** before the handler returns. The list edit still succeeds when FCM throws: log the error and return the mutation result. Do not start the send inside the Firestore transaction, and do not fire it without awaiting.

`createCollaborativeList` / convert does not append activity and does not send. Clone is `"unchanged"` and does not send.

### Why Nitro, not Cloud Functions (v1)

Collab already mutates via Admin SDK in `server/utils/collabLists.ts`. Post-commit fan-out from the same server is enough: at most five other members per list. Revisit **Cloud Functions** or a queue if you add time-window coalescing or need stronger retries.

### Firebase Cloud Messaging (FCM)

- Client: Firebase Web SDK `getToken({ vapidKey, serviceWorkerRegistration })` after permission, using the PWA worker registration. Register the token via the authenticated API.
- **VAPID public key** is client runtime config (`NUXT_PUBLIC_…`). It is not a secret. The Admin SDK sends with the **service account**. Do not put that account or any FCM server key in client config.
- The Firebase emulator does not emulate Cloud Messaging. Token registration and delivery are checked against the real project.
- Server sends a **`notification` payload** (localized title and body) plus a **data payload** for routing. Web-only fields live on `webpush`:
  - `webpush.notification.tag` = `collab:{sharedListId}` (the generic Admin `notification` object does not carry `tag`)
  - `webpush.notification.icon` = absolute URL of the PWA icon
- **Data payload (routing only):** `sharedListId`, `eventType`, `at` (ISO), and the path to open. All values are strings. Do not rely on the SW to rebuild user-visible text from raw event JSON.
- Group tokens by **locale** and **copy variant** (kicked user vs everyone else). `sendEachForMulticast` is one title and body, so it is only valid inside one such group. Per-user send is fine at this size.
- **Service worker:** One bundled worker via **`strategies: 'buildSW'`** (`service-worker/sw.ts`). This `@vite-pwa/nuxt` rejects `injectManifest` for a TypeScript source. The worker owns the push subscription and runs Firebase messaging. FCM payloads are encrypted; a Workbox worker without that code receives the push and does not show the title and body. Do not add a second root `firebase-messaging-sw.js`.
- Background: the Firebase SDK displays a `notification` payload. Do not also call `showNotification` for that same message. `onBackgroundMessage` runs for data-only messages; v1 sends a notification payload, so the click handler is the worker code that must be there.
- Foreground: `onMessage` shows the debounced toast.

### Recipient resolution (pseudocode)

```text
if write was "unchanged": return
events = activity events this mutation appended
if events is empty and write was "delete":
  events = [synthesized list_deleted from the pre-delete snapshot]
if every event is invite_rotated: return
notification = one body for that single event
if events are [ownership_transferred, member_left]:
  notification = one combined body (post-mutation name, both facts)
snapshot = committed doc, or the pre-delete doc when write was "delete"
candidates = snapshot.memberUids - { actorUid }
if member_removed:
  candidates += { targetUid }   // second-person copy for this uid only
for uid in candidates:
  if user.collabPushEnabled !== true: continue
  remember locale + copy variant + token hashes
for each (locale, copy variant) group:
  send that group's tokens one localized message
```

Run this from `editSharedList` **after** `runTransaction` resolves, using the event list and member snapshot the transaction callback returns. Callers only see `value` today; delete has no committed doc to read back.

### Data model

**User doc.** Round-trip the flag. `toUserDocument` must not coerce a missing field to `false`. `serializeUserDocument` omits the key when it is absent and writes `true` or `false` when it is set. Add it to `METADATA_KEYS` so a client metadata save can change an explicit value. Collab and library rewrites go through that serializer with `merge: true`; a serializer that writes `false` whenever parse dropped the field turns the next list edit into “declined” and suppresses later prompts.

```ts
collabPushEnabled?: boolean;
// absent: never asked — do not send, may prompt on join/convert
// false: declined — do not send, do not prompt again
// true: send
```

**Subcollection** `users/{uid}/fcmTokens/{tokenHash}`:

| Field | Purpose |
| --- | --- |
| token | FCM registration token |
| updatedAt | Last registration |
| userAgent | Optional debug |

`tokenHash` is a stable hash of the token (the doc id), so repeat `POST` upserts. Cap stored tokens per user (e.g. **10**). Delete on `registration-token-not-registered` (and similar) from FCM.

**One account per token.** `POST /api/push/tokens` writes the hash under the caller and removes that same hash from any other uid. Keep `fcmTokenIndex/{tokenHash}` → `uid` (or an Admin collection-group lookup) so the previous account stops receiving this browser’s notifications when logout `DELETE` did not run.

### HTTP API (to implement)

| Route | Purpose |
| --- | --- |
| `PUT /api/push/preferences` | Set `collabPushEnabled` to `true` or `false` (never clear it back to absent) |
| `POST /api/push/tokens` | Register FCM token for the session uid; steal the hash from any other uid |
| `DELETE /api/push/tokens` | Remove this browser’s hash on logout or “disable on this device” |

Same session auth as the other collab routes. All push sends are **server-only**.

### Firestore rules

Leave rules closed. The catch-all deny already covers `users/{uid}/fcmTokens` and `fcmTokenIndex`. Do not add a client allow rule. The Admin SDK writes both.

### i18n

Server loads locale strings for `en` / `de` / `hu` (or reuses `collabActivityMessage` with a server-side `t()` bound to `user.locale` from the user doc). Notification text must match activity semantics in all three locales, including the push-only “you were removed” line and the combined transfer-and-leave line.

### Platforms

| Platform | Notes |
| --- | --- |
| Android / desktop Chrome | Full Web Push with installed or engaged PWA. |
| iOS | Web Push only for **home-screen installed** PWA; mention briefly in legal / device nudge. |

## FCM pricing (Spark / free Firebase)

**FCM is a no-cost Firebase product** on both the **Spark** (no payment method) and **Blaze** plans. There is **no per-message charge** for downstream Cloud Messaging.

Practical limits for this app:

| Limit | Implication for MyMDb |
| --- | --- |
| Default **600,000 downstream messages per minute per project** | Absurd headroom for ≤6 members × collab edits. |
| HTTP **429** if quota exceeded | Not expected; log and retry with backoff if it ever happens. |
| Firestore / Netlify | Collab data and Nitro sends are billed or quota’d separately; FCM itself stays free. |

Official references:

- [Firebase pricing](https://firebase.google.com/pricing) — Cloud Messaging listed as no-cost.
- [Firebase pricing plans](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans) — FCM under “no-cost products.”
- [FCM throttling and quotas](https://firebase.google.com/docs/cloud-messaging/throttling-and-quotas) — per-minute downstream quota.

## MVP implementation checklist

1. Firebase Console: Web Push certificates (VAPID public key). Public key in client runtime config. Admin messaging uses the existing service account.
2. `@vite-pwa/nuxt` `buildSW` worker: Firebase messaging, `notificationclick` navigation, existing Workbox caching. Pass that registration into `getToken`.
3. Client composable: permission, token lifecycle, foreground toasts, join/convert nudge only when the flag is absent, device nudge when the flag is `true` and this browser is not granted, Profile toggle writing `true` / `false`.
4. `POST` / `DELETE` token routes + preference patch. Token hash doc id, steal-from-other-uid on register. No new client Firestore rules.
5. Round-trip `collabPushEnabled` in `toUserDocument`, `serializeUserDocument` (omit when absent), and `METADATA_KEYS`.
6. `server/utils/collabPush.ts` (name TBD): recipient resolver, i18n, grouped FCM send, token pruning. Await it from `editSharedList` after commit; swallow FCM failures. Synthesize delete. Combine transfer-and-leave.
7. Push-only i18n keys; `pages/legal.vue` + en/de/hu.
8. Tests: recipient resolver (actor excluded, kicked copy, deleted snapshot, transfer-and-leave as one send, absent vs `false`); copy helper; manual matrix below.

## Manual test matrix

- [ ] Item add/remove/rename; member join/leave; kick; ownership transfer; delete list.
- [ ] Actor never receives push for own action.
- [ ] Kicked user receives the second-person line; remaining members receive the `member_removed` line.
- [ ] Delete sends from the pre-delete snapshot. No `list_deleted` row in Recent activity. Tap opens home.
- [ ] Transfer and leave produces **one** notification that states both the new owner and that the former owner left.
- [ ] Unchanged writes (duplicate add, rename to the same name) and invite rotation send nothing.
- [ ] Flag absent: no send, prompt on join/convert. Explicit `false`: no send, no prompt. `true`: sends resume without a new browser prompt when permission is already granted.
- [ ] A later library or collab save does not clear an explicit `true` / `false` or turn absent into `false`.
- [ ] Second device: account on, device nudge, separate token.
- [ ] Second account on the same browser: the previous uid loses that token even when logout `DELETE` did not run.
- [ ] Foreground: toasts debounced; no system notification beside the toast.
- [ ] Background: tray notification. Tap while a window is already open navigates that window. Cold tap opens the route.
- [ ] Rapid adds: the same-list tag **replaces** the previous notification (latest body only), on Android.
- [ ] Invalid token removed after a failed send.
- [ ] FCM error does not fail the list edit.

## Deferred (v2+)

- Time-window coalescing (“5 changes on «Horror night»”).
- Per-list mute, quiet hours.
- Home-screen **badge** via Badging API + unread model.
- Cloud Function trigger on `sharedLists` writes for isolated retry/coalescing.

## Related code (today)

```
types/collab.ts                              — activity event types (list_deleted is unused by delete)
domain/collab/activityMessage.ts             — activity copy (reuse for push body)
domain/collab/mutateSharedList.ts            — transfer then leave appends two events
domain/collab/caps.ts                        — sharedActivityForUi, invite_rotated filter
components/CollabActivityPanel.vue           — collapsed activity UI
server/utils/collabLists.ts                  — editSharedList seam; delete returns "delete"
domain/user-document/vueFireStore.ts         — toUserDocument / serializeUserDocument round-trip
domain/user-document/libraryWriteGuard.ts    — METADATA_KEYS
firestore.rules                              — catch-all deny; do not open token subcollections
nuxt.config.ts                               — pwa buildSW, messagingSenderId
pages/legal.vue                              — privacy / processors
```
