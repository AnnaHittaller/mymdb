# Collaborative lists — feature plan

**Status:** Planning complete (implementation not started)  
**Date:** 2026-11-29  
**ADR:** [`docs/adr/0001-collaborative-lists.md`](../adr/0001-collaborative-lists.md)  
**Issue:** [GitHub #25](https://github.com/AnnaHittaller/mymdb/issues/25)

This document preserves **all product and technical decisions** from design sessions. The ADR is the short decision record; **this file is the long-form spec** implementers should read first.

---

## 1. Goals

- Multiple signed-in MyMDb users **edit one list together** (Spotify-style collaborative playlist).
- The list appears on **each member's** lists index and profile, with a clear **shared** marker and **who** is on the list (`UAvatarGroup`).
- **Publish list link** and **import shared snapshot** stay exactly as today (read-only, one-way copy).
- **Seen** stays **personal** (account-wide `seenKeys`), including on collaborative list pages — no “watched together” or per-member visibility on rows.

---

## 2. How lists work today (baseline)

| Concern | Today |
| --- | --- |
| List metadata | `users/{uid}.lists[]` — `kind: "system"` \| `"custom"` |
| Titles on a list | `users/{uid}.movies[]` with `memberships: [{ listId, joinedAt }]` |
| Share to the public | POST `/api/share/lists` → `publishedLists/{shareId}` snapshot (Admin SDK only) |
| Someone else's snapshot | Import into **their** user doc as a **copy** (private custom list) |
| Real-time | VueFire `useDocument` on **own** user doc only |
| Seen | `seenKeys` on user doc — **not** list-scoped; list page “hide seen” uses **your** keys |
| Firestore client access | `users/{uid}` read/write for owner only; `publishedLists` denied for clients |
| Caps | 50 custom lists; 200 titles per list |

Collaborative lists **change** where titles live for shared lists only; private custom and system lists are unchanged.

---

## 3. Product boundaries

### 3.1 In scope (v1)

- Convert an **existing private custom list** to collaborative via **invite to collaborate** (not “create as shared” at list creation time).
- **Owner + up to 5 editors** (6 accounts total).
- **Invite link + explicit accept**; owner **rotates** link to revoke old URLs (no expiry in v1).
- **Kick** (owner), **leave** (editor or owner).
- **Clone / duplicate** from list detail menu for **any custom list** (private or collaborative) → new **private** list; no collaborators copied.
- **Activity** on shared list page: collapsible, **last 10** events (more stored server-side, e.g. ~50).
- **Library backup** rules for owners vs editors (below).
- **`pages/legal.vue`** updated in the same release.

### 3.2 Explicitly out of scope (v1)

- Collaborative **system** lists (`my-movies`, `watch-next`).
- Group watched state (`watchedBy`, “who already watched”, “everyone watched”).
- Dual-write seen (marking seen on shared list also auto-setting global seen without user intent).
- **Making collaborative private again** by reverting storage shape (items back into `movies[].memberships` and deleting shared doc). “Private again” means **no other members** (kicks), not reverting to `kind: "custom"`.
- Client **direct writes** to `sharedLists` (all mutations go through APIs).
- Import that **bulk-writes** or **overwrites** the live shared list canon.
- Invite link **expiry** (follow-up).
- Editor **removing other members** (only owner kick).

### 3.3 Unchanged existing features

- **ShareListModal** / published snapshots / `SharedListImportPicker` — still import a **snapshot** as a private copy; unrelated to live collaboration.
- Personal **publish** from a collaborative list: still allowed for owner (same as any list they control); snapshot is a **point in time**, not the live doc.

---

## 4. Mental model for users

1. **Private custom list** — only you; titles live in your library memberships.
2. **Collaborative list** — one **shared catalog** everyone edits; you also have a **shortcut** on your profile (`kind: "shared"` pointer).
3. **Publish link** — read-only frozen copy for guests/importers.
4. **Duplicate list** — your own new private list with the same titles (fork), whether source was private or collaborative.

---

## 5. Storage architecture

### 5.1 Canonical: `sharedLists/{sharedListId}`

- **Single source of truth** for: list title, members, items, activity, invite token hash.
- Item shape aligns with **`PublishedListItem`** (id, mediaType, title, poster, rating) plus metadata such as `addedAt`, `addedByUid`.
- **200 title cap** on this document (same as private lists).

### 5.2 Per-user pointer: `users/{uid}.lists[]`

```ts
{
  kind: "shared";
  id: string;           // stable local id (UI, backup keys, profile ordering)
  sharedListId: string; // Firestore id of sharedLists doc
  name: string;         // display mirror of canonical title (updated when shared name changes)
  renamable: false;     // title edits go to shared doc via API
  createdAt: Date;
}
```

- Each **shared pointer counts as one list** toward **MAX_CUSTOM_LISTS (50)**.
- Editors do **not** store shared list memberships on `movies[].memberships`.

### 5.3 Option B — personal library (lazy upsert)

When **you** add a title to a collaborative list (or use **save to list** from a row with that title’s payload):

1. **Write** the item to `sharedLists` (via API).
2. **Upsert** a minimal `UserMovie` in **your** `movies[]` if absent — so pickers, search, and `isOnAnyList`-style UX can stay coherent.
3. Do **not** attach a `memberships[]` entry for the shared list on that movie — membership is implied by shared doc + pointer.

When **you** use **save to list** (bookmark) from a collaborative list row:

- **Private lists** — existing `toggleListMembership` on your user doc (works even if you only knew the title from the shared list).
- **Another collaborative list** — collab API add item.
- **Remove from this collaborative list** — collab API, **not** `removeFromList` on user doc.

**Rejected alternatives (for the record):**

- **Option A:** Items only on shared doc; your library untouched → bookmark/highlight and backup story get confusing.
- **Option C:** Must have title in library before adding to shared → too much friction for “build a queue together.”

---

## 6. Seen behavior

- On collaborative list detail, **seen toggle = only your `seenKeys`** (same semantics as elsewhere in the app).
- **No** shared `watchedBy` field on items.
- **No** UI for “who watched what” or “watched together.”
- **“Hide seen” filter** on list page continues to mean **hide titles you personally marked seen** (not group state).

Rejected: list-scoped watched state, dual-write to `seenKeys` by default, optional “sync to my library seen” as v1 requirement.

---

## 7. Members, invites, and access

### 7.1 Roles

| Role | Who |
| --- | --- |
| **Owner** | User who converted the list to collaborative (stored as `ownerUid`) |
| **Editor** | Accepted invite; in `memberUids` but not owner |

### 7.2 Invite flow

1. Owner opens **invite** from list detail (owners only).
2. Server ensures **`inviteTokenHash`**; returns URL (e.g. app route + token query or path segment).
3. Recipient must be **signed in**; **accept** endpoint adds them to `memberUids`, writes pointer on their user doc, logs `member_joined` if under cap.
4. **Rotate invite:** owner action replaces token hash → previous links invalid.
5. **Cap:** cannot accept if already **6 members**; show clear error.
6. **Already a member:** accept is idempotent (no duplicate pointer).

### 7.3 Leave, kick, delete

| Event | Behavior |
| --- | --- |
| **Editor leaves** | Remove uid from `memberUids`; remove **their** pointer only; shared doc remains |
| **Owner leaves (with other members)** | **Not allowed** until **ownership transfer** (§7.5). Menu: **Transfer ownership** or **Delete**; no standalone **Leave**. |
| **Owner leaves (sole member)** | **No Leave control** — only **Delete list** (walking away from a solo shared doc = delete; see Q18). |
| **Owner kicks editor** | Remove uid + pointer; log `member_removed`; **practical way to make list “solo” again** without changing storage model |
| **Owner deletes list** | Delete `sharedLists` doc; remove **all** members' pointers via API |

Editors **cannot** delete the list, kick others, create invite links, or transfer ownership.

### 7.4 Transfer ownership (v1)

Required before the **current owner** can leave while **any other member** remains.

1. Owner opens **Transfer ownership** on list detail (owners only; disabled if sole member or no editors).
2. Owner **must pick an editor** already in `memberUids` (not themselves).
3. **Transaction:**
   - Set `ownerUid` to the chosen uid.
   - Update `members.{uid}.role`: new owner → `owner`; former owner → `editor` (stays in `memberUids`).
   - Log activity `ownership_transferred` (fromUid, toUid, display names).
4. **Former owner may then leave** like any editor (same `leave` endpoint), or stay as editor.
   - UI may offer **“Transfer and leave”** (one confirm) = transfer transaction + immediate leave for former owner in one API call.
5. **New owner** gains: delete, invite/rotate, kick. Editors unchanged.
6. **Library backup:** “Owner full export” always follows current **`ownerUid`**, not “who converted the list.”

**Rejected for v1:** Owner leave without transfer; auto-promote on leave.

### 7.5 After all editors are gone

- List stays a **shared document** with **owner only**.
- UI may hide collaborative chrome when `memberUids.length === 1` (implementation detail), but **no migration** back to `kind: "custom"` with local memberships.

---

## 8. Permissions matrix (v1)

| Action | Owner | Editor |
| --- | --- | --- |
| Add item | ✓ | ✓ |
| Remove item | ✓ | ✓ |
| Rename list title | ✓ | ✓ (activity logged) |
| Toggle personal seen on row | ✓ | ✓ |
| Save title to **private** lists (picker) | ✓ | ✓ |
| Invite / copy invite link / rotate | ✓ | ✗ |
| Kick member | ✓ | ✗ |
| Transfer ownership | ✓ (pick editor) | ✗ |
| Leave list | ✗ while owner; ✓ after transferring and becoming editor | ✓ |
| Delete list | ✓ | ✗ |
| Clone to private list | ✓ | ✓ |
| Publish read-only snapshot (existing) | ✓ | Use existing rules for who can open share modal on their view |

---

## 9. Converting private → collaborative (one-way)

1. Owner chooses **invite to collaborate** on a **custom** list (not system lists).
2. **Transaction (conceptual):**
   - Create `sharedLists/{id}` with items copied from current `moviesInList(listId)` (catalog fields).
   - Replace user's list row: `kind: "custom"` → `kind: "shared"` with `sharedListId`.
   - Remove `listId` from all `movies[].memberships` for that list (movies rows may remain if other memberships or for lazy-upset titles).
3. Owner is first member with role owner; invite flow proceeds.
4. **No UI** to “unshare” except: kick everyone, **clone** to private, or **delete** shared list and manually use a clone.

---

## 10. Clone (duplicate list)

- **Where:** List detail edit/menu — alongside rename / delete — for **all custom lists** (private and collaborative).
- **Result:** New **`kind: "custom"`** private list; copy **items only** from local memberships OR shared doc snapshot.
- **Does not copy:** collaborators, invite links, activity log.
- **Does not count** toward collaborator cap (it's a separate private list).
- **Caps:** Respect 50 lists and 200 titles; **toast** if titles skipped due to cap (`ListCapError` / existing cap toast patterns).
- **Naming:** User provides / default name per normal rules (`MIN_LIST_NAME_LENGTH`, `MAX_LIST_NAME_LENGTH`).

---

## 11. URLs and routing

- **Collaborative:** `/lists/c/{sharedListId}` — **stable**; owner rename changes display name, not URL.
- **Private custom:** keep current name-derived slug per user (`listPath`, `listPathSegments`).
- Cards link cooperative lists to `/lists/c/...`.
- Invite accept deep-links should land on accept flow then list page.

Implementation note: extend or split `pages/lists/[slug].vue` so `c` + id resolves via pointer + shared snapshot, not only `findListByPathSegment` on local slugs.

---

## 12. Real-time refresh

- Members subscribe with **`onSnapshot`** (VueFire or equivalent) to `sharedLists/{sharedListId}` for **read-only** live updates (items, title, members).
- Pointer changes (join/leave/delete) update via **user doc** listener already in place.
- **Writes:** HTTP API; on success, snapshot delivers updates to all listeners.
- **Offline:** Match existing app behavior — block writes with offline toast (`useUserDocument` guarded writes); shared mutations should not queue silently unless product later adds explicit offline support.

---

## 13. Security

- **Firestore rules:** `sharedLists/{id}` — `get` if `request.auth.uid in resource.data.memberUids`; **all writes `false`**.
- **APIs:** `requireAuthUid`; verify owner/editor for each action; use Admin SDK transactions for multi-doc updates (pointer on accept, delete all pointers on list delete).
- **Invite token:** Store **hash** only; compare on accept; rotate invalidates prior URLs.
- **No** list of members or titles exposed to non-members via client rules.
- **Usernames / display names** on shared doc for avatars — visible only to members (same as doc read rule).

---

## 14. Activity log

### 14.1 Stored events (examples)

- `item_added`, `item_removed`
- `title_renamed`
- `member_joined`, `member_left`, `member_removed`, `ownership_transferred`
- Optionally `invite_rotated`, `list_deleted` (if shown to owner before redirect)

Each entry: `at`, `actorUid`, `actorDisplayName` (denormalized), payload (title, item id, old/new name).

### 14.2 UI

- Collapsible section on collaborative **list detail** only (v1).
- Show **last 10** chronologically (newest first or oldest first — pick one in UI and stay consistent).
- Store more server-side (~50) for future “view all”.

---

## 15. UI surface checklist

| Surface | Behavior |
| --- | --- |
| Lists index / profile cards | `[Shared]` accent label after title; member `UAvatarGroup` on subline; title + count from shared snapshot |
| List detail header | `[Shared]` after title count; avatars; view actions invite → members → share → edit; edit mode: done, duplicate, delete |
| List detail rows | Same row chrome as private lists; remove → collab API; seen → personal `setSeen` |
| `ListPickerOverlay` | Private lists via existing API; other collaborative lists via collab API |
| `MovieCollectionCard` | No add-to-list on card (unchanged); navigation only |
| Share snapshot modal | Unchanged — publishes **snapshot**, not live collaboration |
| Create list modal | Does **not** add “shared at creation” |

---

## 16. Library backup — export

### 16.1 Payload rules

| Your role on list | When list is selected in export |
| --- | --- |
| **Owner** | Full **items** in JSON (like a private list) plus collaborative metadata (`sharedListId`, role) |
| **Editor** | **Reference only**: `sharedListId`, display name, role — **no `items` array** |

### 16.2 Export UI copy

When the user selects **any collaborative list where they are not owner**, show a **muted warning** in the export modal — same **pattern** as `profile.libraryBackup.overwriteWarning` in `LibraryBackupExportModal.vue`:

- Example intent (i18n in `en` / `de` / `hu`): *“Collaborative lists you don’t own are included only as links to the live list. Their titles are not exported in this file.”*
- Show when those lists are checked, not only at download time.

Editors can still export **private** lists on the same file as reference rows for collaborative lists.

---

## 17. Library backup — import / restore

### 17.1 Editor reference rows

**References round-trip:** restore **recreates or keeps the pointer** so the user **stays on** that shared list. It **does not inject titles** from the file — there are none in a reference row.

- On import, validate membership still exists (API or read shared doc + rules).
- If user was **kicked** or list was **deleted**, surface a clear **“link lost”** (or equivalent) state for that row — **separate from** merge/overwrite messaging for private lists.
- **Do not** create a fake private list from a stale reference unless the user explicitly uses **clone** inside the app.

### 17.2 Owner full payload (owner exported items from collaborative list)

**Clone on import:** importing a backup that contains a **full item payload** for a collaborative list the user owns must **not** overwrite `sharedLists`.

- Create a **new private custom list** with those items (subject to caps).
- Optionally restore/update **pointer** to live shared list separately if the backup also includes reference metadata — **live canon always wins** for the shared doc.
- User education: export of owned collaborative list is a **portable snapshot**; re-import is a **fork**, not a restore-into-shared.

### 17.3 Global import rules

- **Never** bulk-write `sharedLists` from import.
- Private list merge/overwrite behavior stays as today for **non-collaborative** lists in the file.
- Stale `sharedListId` after kick/delete: show per-list result in import summary (like `skippedCap`, `listsCreated`).

---

## 18. Legal and privacy

Update **`pages/legal.vue`** in the same release to cover:

- Collaborative lists share **list content** and **member display names** with other members.
- **Activity log** may show who made changes.
- **Deletion** and **kick** remove access; pointers removed; what happens to exported JSON references.
- Distinction between **published snapshot** (public link) and **collaborative membership** (signed-in only).

---

## 19. Caps and errors

| Limit | Applies to |
| --- | --- |
| 50 lists | Private custom **+** shared pointers combined |
| 200 titles | Per shared list document |
| 6 accounts | Owner + 5 editors |

Reuse existing patterns: `ListCapError`, `ListCountCapError`, `useListCapToast`, offline write toast.

---

## 20. Suggested API routes (reference)

All authenticated; membership enforced server-side.

| Method | Route | Notes |
| --- | --- | --- |
| POST | `/api/collab/lists` | Convert private → shared |
| PATCH | `/api/collab/lists/:id` | Rename |
| DELETE | `/api/collab/lists/:id` | Owner delete |
| POST | `/api/collab/lists/:id/items` | Add |
| DELETE | `/api/collab/lists/:id/items` | Remove |
| POST | `/api/collab/lists/:id/invites` | Create/rotate invite |
| POST | `/api/collab/invites/accept` | Join |
| POST | `/api/collab/lists/:id/members/:uid/remove` | Kick |
| POST | `/api/collab/lists/:id/ownership/transfer` | Body: `newOwnerUid`; optional `leaveFormerOwner: true` |
| POST | `/api/collab/lists/:id/leave` | Self leave (editors; former owner after transfer) |
| POST | `/api/collab/lists/:id/clone` | Server-side clone optional; or client-only private create + copy |

Lazy library upsert may run **client-side after successful add** or **server-side in same transaction** as item add — implementation choice; product behavior is Option B.

---

## 21. Implementation order

1. Types + domain tests (migrate-to-shared, clone, caps, backup plan helpers).
2. Firestore collection + rules (member read only).
3. Server APIs + admin helpers.
4. `useSharedList` + list resolution in `useUserDocument`.
5. Routing `/lists/c/:id` + `ListDetailPage` branch.
6. Cards (badge, `UAvatarGroup`).
7. Invite / accept / members / kick / leave UI.
8. Clone menu.
9. Backup format + export/import UI + `planLibraryImport`.
10. Legal + i18n.

---

## 22. Planning decision log (Q&A)

| # | Question | Decision |
| --- | --- | --- |
| Q1 | Same as publish/import? | **New feature;** publish/import unchanged |
| Q2 | Storage | **Canonical `sharedLists` + user pointers** |
| Q3 | Which lists | **Custom only;** invite on existing list (not create-as-shared) |
| Q4 | Library | **Option B** lazy upsert; shared membership not on `movies[].memberships` |
| Q5 | Lazy upsert | **Yes** |
| Q6 | Seen | **Personal `seenKeys` only;** no group watched |
| Q7 | Invites | **Link + accept;** cap **5 editors + owner** |
| Q8 | Roles | Owner: delete, invite, rotate, kick; editors: edit items & title; no delete/kick/invite |
| Q9 | Activity | **Yes;** UI last **10**, collapsible |
| Q10 | Cap meaning | **Owner + 5 others** |
| Q11 | Invite vs rename | **Invite owner-only;** title rename any editor |
| Q12 | Writes | **Server APIs;** client snapshot read |
| Q13 | URLs | **`/lists/c/{sharedListId}`** |
| Q14 | Revert sharing | **One-way convert;** clone escape; kick to go solo |
| Q15 | Delete/leave | As matrix §7.3 |
| Q16 | Backup | **Owner full export;** editor reference; owner import **clones private** |
| Q17 | Legal | **`pages/legal.vue` yes** |
| Q18 | Sole owner after kicks | **Stay `kind: "shared"`** |
| Q19 | Editor export/import | **Reference in file;** import keeps pointer; warning string like overwrite |
| Q20 | 50 cap | **Shared pointers count** |
| Q21 | Invite token | **Rotatable;** no expiry v1 |
| — | Clone | **All custom lists;** list detail menu; no collaborators copied |
| — | Owner leave | **v1 with transfer:** no leave while owner unless **transfer to editor** first; sole owner: **delete only**, no leave |
| — | Backup owner | **Full export follows `ownerUid`** after transfer |

---

## 23. Related code (starting points)

- `domain/user-document/createUserDocument.ts` — list/membership mutations
- `types/list.ts` — extend `UserList`
- `composables/useUserDocument.ts` — provide merged list API
- `components/ListDetailPage.vue`, `pages/lists/[slug].vue`
- `components/ListPickerOverlay.vue`, `MovieCard.vue`
- `server/api/share/lists.post.ts`, `server/utils/publishedListSnapshots.ts` — patterns for Admin SDK
- `firestore.rules` — today user-doc-only writes
- `domain/library-backup/*`, `components/profile/LibraryBackupExportModal.vue`, `LibraryBackupImportModal.vue`
- `pages/legal.vue`

---

*When implementation diverges from this plan, update this file and the ADR, and note the change on issue #25.*