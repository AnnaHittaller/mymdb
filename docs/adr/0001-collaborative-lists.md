# ADR-0001: Collaborative lists

**Status:** Accepted  
**Date:** 2026-11-29  

## Context

MyMDb lists today live entirely in `users/{uid}`: custom list metadata in `lists[]`, membership on `movies[]`. **Publish/import** copies a read-only snapshot to `publishedLists` (Admin SDK only). Real-time sync is per-user via VueFire.

We want **Spotify-style collaborative lists**: one canonical list, multiple signed-in editors, visible on each member's profile, without changing publish/import behavior.

Planning was stress-tested in chat (2026-11-29). This ADR is the **decision record** (context, choices, consequences). For how the feature works in code, see [`docs/features/collaborative-lists.md`](../features/collaborative-lists.md).

## Decision

Introduce **collaborative lists** as a new capability:

| Topic | Choice |
| --- | --- |
| vs publish/import | Unchanged; collaborative lists are separate |
| Eligibility | **Custom lists only**; convert via **invite to collaborate** on an existing private list |
| Storage | Canonical doc `sharedLists/{sharedListId}`; each member has `lists[]` pointer `kind: "shared"` |
| Writes | **Authenticated HTTP APIs** + Admin SDK; **no** client Firestore writes to shared docs |
| Reads | Client `onSnapshot` on `sharedLists/{id}` where rules allow member `get` |
| URLs | `/lists/c/{sharedListId}` (stable; name changes do not break bookmarks) |
| Members | **Owner + up to 5 editors** (6 accounts max) |
| Invites | Owner-only; **link + explicit accept**; **one rotatable invite token** per list (no expiry v1) |
| Seen | **Personal `seenKeys` only** on shared list UI (same toggles as private lists); no group-watched state |
| Library rows | **Option B:** items authoritative on shared doc; **lazy upsert** into actor's `movies[]` when they edit; shared membership **not** stored on `movies[].memberships` |
| Convert | **One-way** private → collaborative; **clone** is the escape hatch to a private fork |
| After kicks | List stays `kind: "shared"` with owner as sole member (no revert to local custom storage) |
| Caps | Shared pointers count toward **50** custom lists; **200** titles per shared list |
| Clone | **All custom lists** (private + collaborative): new **private** list, copy items only; menu on list detail |
| Activity | Server append log; UI shows **last 10** events in collapsible panel |
| Legal | Update `pages/legal.vue` in the same release (shared data, usernames, activity, deletion) |
| i18n | `en`, `de`, `hu` |

## Data model

### `sharedLists/{sharedListId}`

| Field | Purpose |
| --- | --- |
| `schemaVersion` | Migrations |
| `name` | Canonical title |
| `ownerUid` | Delete, invites, kick |
| `memberUids` | `string[]`, max 6 |
| `members` | Optional map: `displayName`, `role: "owner" \| "editor"`, `joinedAt` (for `UAvatarGroup`) |
| `items` | Minimal catalog rows (align with `PublishedListItem`: id, mediaType, title, poster, rating) + `addedAt`, `addedByUid` |
| `inviteTokenHash` | Rotated by owner to revoke old links |
| `activity` | Recent events (cap stored length ~50; UI 10) |
| `createdAt`, `updatedAt` | ISO strings |

### User `lists[]` pointer

```ts
type UserList =
  | { kind: "system"; id; name; renamable; createdAt }
  | { kind: "custom"; id; name; renamable; createdAt }
  | {
      kind: "shared";
      id: string; // local stable id for profile UI / backup keys
      sharedListId: string;
      name: string; // mirror of shared title for display
      renamable: false;
      createdAt: Date;
    };
```

### Firestore rules

Today only `users/{uid}` allows client read/write. Extend with:

- `sharedLists/{id}`: `get` if `request.auth.uid in resource.data.memberUids`; **writes denied** (API only).
- `publishedLists` unchanged (client denied).

## Permissions

| Action | Owner | Editor |
| --- | --- | --- |
| Add/remove items | ✓ | ✓ |
| Rename list title | ✓ | ✓ (activity log) |
| Invite / rotate link | ✓ | ✗ |
| Kick editor | ✓ | ✗ |
| Transfer ownership | ✓ (to an editor) | ✗ |
| Leave | ✓ after transfer (or as editor) | ✓ |
| Delete list | ✓ | ✗ |
| Clone to private | ✓ | ✓ |
| Personal seen toggle | ✓ | ✓ |
| Publish snapshot link | ✓ (existing feature; unchanged) | Per existing list rules |

**Delete list (owner):** Remove shared doc; remove all members' pointers (API).

**Kick / leave:** Update `memberUids` and affected user pointers only.

**Owner leave (v1):** Not while owner with other members unless **ownership transferred** to an editor first (`ownerUid` updated; former owner becomes editor, may leave). **Sole owner:** no Leave — **delete** only. Backup full export follows current `ownerUid`.

## HTTP API (sketch)

All routes: `requireAuthUid`, membership checks, transactional where needed.

| Route | Purpose |
| --- | --- |
| `POST /api/collab/lists` | Create shared doc + convert local list (owner); migrate items off `movies[].memberships` |
| `GET /api/collab/lists/:id` | Optional bootstrap; prefer client snapshot |
| `PATCH /api/collab/lists/:id` | Rename title |
| `DELETE /api/collab/lists/:id` | Owner delete |
| `POST /api/collab/lists/:id/items` | Add item (+ lazy upsert actor library server-side or client after success) |
| `DELETE /api/collab/lists/:id/items` | Remove item |
| `POST /api/collab/lists/:id/invites` | Generate/rotate invite token; return accept URL |
| `POST /api/collab/invites/accept` | Body: token → join if under cap |
| `POST /api/collab/lists/:id/members/:uid/remove` | Owner kick |
| `POST /api/collab/lists/:id/ownership/transfer` | Transfer ownership; optional leave former owner |
| `POST /api/collab/lists/:id/leave` | Self leave (editors; ex-owner after transfer) |
| `POST /api/collab/lists/:id/clone` | New private custom list + copy items (respect caps) |

Activity events appended on mutating routes: `item_added`, `item_removed`, `title_renamed`, `member_joined`, `member_left`, `member_removed`, `ownership_transferred`, `list_deleted` (optional).

## UI

Implemented behavior is documented in [`docs/features/collaborative-lists.md`](../features/collaborative-lists.md). Summary:

- **List cards** (`MovieCollectionCard`): **`[Shared]`** accent label after title; **`UAvatarGroup`** on the count line (no outline badge).
- **List detail:** Branch for `kind: "shared"` — items from `useSharedList(sharedListId)`; personal `seenKeys`; bookmark → `ListPickerOverlay` (+ shared targets via collab API).
- **Header actions:** View mode order invite → members → share → edit (owner-gated where needed); share / invite / members hidden in **edit mode**; duplicate + delete **edit mode only**.
- **Remove from list:** Shared API, not `removeFromList` on user doc.
- **Owner:** invite, members (kick, transfer), delete. **Leave** only for editors (or ex-owner after transfer); sole owner deletes instead of leaving.
- **Activity:** Collapsible panel; last 10 entries.

### Routing

- New route or extend `pages/lists/[slug].vue`: segment `c` + `sharedListId` under `/lists/c/:sharedListId`.
- Private lists keep name-derived slugs.

## Convert private → collaborative

1. Owner starts collaborate flow from list detail.
2. API creates `sharedListId`, copies items from local memberships into `sharedLists` doc.
3. Owner `lists[]`: replace `kind: "custom"` with `kind: "shared"` pointer; strip memberships for that list id from `movies[]`.
4. Invites proceed via accept flow.

## Clone (private + collaborative)

- List detail menu: **Duplicate list**.
- Creates new `kind: "custom"` list; copies items; **no** collaborators.
- Enforce 50-list / 200-title caps; toast on trim (`ListCapError` pattern).

## Library backup

| Exporter role | Collaborative list in file |
| --- | --- |
| **Owner** | Full items (like private list) + `sharedListId` metadata |
| **Editor** | **Reference only** (`sharedListId`, name, role) — **no items** |

**Export UI:** When selection includes collaborative lists where user is not owner, show muted warning (pattern of `profile.libraryBackup.overwriteWarning`): titles for those lists are not in the file.

**Import:**

- **Editor references:** Restore pointer only; user stays joined to live shared list; no title merge from file.
- **Owner full payload:** **Clone on import** — creates a **new private custom list** from file items; **does not** overwrite the live shared canon.
- If shared list gone or access revoked: clear user-facing error / stale reference state.
- Never bulk-write `sharedLists` from import.

## Implementation slices

1. Types (`types/list.ts`, `types/collab.ts`), domain pure functions + tests (migrate, clone, caps).
2. Firestore collection + `firestore.rules` member read.
3. Server APIs + `publishedListSnapshots`-style admin utilities.
4. `useSharedList` composable; extend `useUserDocument` list resolution.
5. Routing + `ListDetailPage` branch + cards + avatars.
6. Invite / accept / members UI.
7. Clone action.
8. Backup format + export/import UI strings + `planLibraryImport` behavior.
9. `pages/legal.vue` + i18n.

## Consequences

- **Positive:** Clear separation from snapshots; real-time multi-user editing; reuses `PublishedListItem` shape and publish mental model for “public read-only vs live collab.”
- **Negative:** Dual code paths for list membership (local vs shared); more API surface; backup/import rules must be documented to users.
- **Follow-ups:** Group-watched state (explicitly out of scope); invite expiry; editor-initiated export of references only.

## Related code today

- User lists: `domain/user-document/createUserDocument.ts`, `types/list.ts`
- Share snapshots: `server/api/share/lists.post.ts`, `types/share.ts`
- List UI: `components/ListDetailPage.vue`, `pages/lists/[slug].vue`
- Backup: `domain/library-backup/*`, `components/profile/LibraryBackupExportModal.vue`