# Collaborative lists

This is the **feature guide** for collaborative lists in MyMDb: product behavior, architecture, and where to change code.

For **why** the feature is shaped this way (short decision record), see [`docs/adr/0001-collaborative-lists.md`](../adr/0001-collaborative-lists.md).

## What it does

Signed-in users can turn a **private custom list** into a **shared collaborative list** so up to **five other editors** (six accounts total including the owner) maintain **one canonical list** in Firestore. Each member sees the list on their profile; changes sync in real time.

This is **not** the same as **publish / import** (read-only snapshots under `publishedLists`). Snapshot sharing is unchanged.

### Member experience

| Topic | Behavior |
| --- | --- |
| Convert | Owner uses **Invite to collaborate** on a **custom** list (one-way). System list entries cannot convert. |
| Join | Owner shares an invite link; invitee opens `/lists/join/:token`, signs in, and accepts. |
| URLs | Live list: `/lists/c/{sharedListId}` (stable when the title is renamed). |
| Seen marks | **Personal only** (`seenKeys` on the user doc). Editors do not see each other’s seen state. |
| Caps | **50** list pointers (custom + shared combined), **200** titles per shared list, **6** members max. |
| Duplicate | **Edit list** → **Duplicate list** creates a new **private** custom list with copied titles (no members). |
| Leave / kick | Editors may leave; owner may remove editors. Owner deletes the list or transfers ownership before leaving when others remain. |
| Offline | Collab writes use HTTP APIs; offline attempts show the standard offline toast (no optimistic shared writes). |

### Distinction: snapshot share vs collaboration

- **Share** (existing modal): publishes a **point-in-time snapshot** anyone with the link can import/view per today’s rules.
- **Collaborate**: **signed-in members** edit the **live** `sharedLists/{id}` document via authenticated APIs.

## Data model

### Canonical document: `sharedLists/{sharedListId}`

Server-written only (Admin SDK in Nitro routes). Clients may **read** via `onSnapshot` when `request.auth.uid` is in `memberUids`.

Fields include `name`, `ownerUid`, `memberUids`, optional `members` (display names for avatars), `items`, hashed invite token, `activity`, timestamps. See `types/collab.ts` and ADR for the full shape.

### User pointer: `lists[]` entry

```ts
{
  kind: "shared";
  id: string;           // local id for profile UI / backup
  sharedListId: string;
  name: string;       // mirrored title for offline display
  renamable: false;
  createdAt: Date;
}
```

Private custom lists stay `kind: "custom"`. After convert, titles for that list live on the shared doc; memberships for that list id are removed from `movies[]` (see `domain/collab/convertCustomList.ts`).

### Firestore rules

`sharedLists/{id}`: `get` allowed for members; **client writes denied**. All mutations go through `/api/collab/*`.

## HTTP API

All routes require Firebase ID token (`Authorization: Bearer …`) and enforce membership or owner rules in `server/utils/collabHttp.ts` / `server/utils/collabLists.ts`.

| Route | Purpose |
| --- | --- |
| `POST /api/collab/lists` | Convert custom list → shared (`body: { listId }`) |
| `PATCH /api/collab/lists/:id` | Rename title |
| `DELETE /api/collab/lists/:id` | Owner delete |
| `POST /api/collab/lists/:id/items` | Add title |
| `DELETE /api/collab/lists/:id/items` | Remove title |
| `POST /api/collab/lists/:id/invites` | Create/rotate invite; returns accept URL |
| `POST /api/collab/invites/accept` | Join via token |
| `POST /api/collab/lists/:id/members/:uid/remove` | Owner kick |
| `POST /api/collab/lists/:id/ownership/transfer` | Transfer ownership |
| `POST /api/collab/lists/:id/leave` | Editor (or ex-owner) leave |
| `POST /api/collab/lists/:id/clone` | Duplicate to new private list |

Domain logic and tests: `domain/collab/*` (mutations, caps, clone, backup planning, activity messages).

## Client architecture

| Piece | Role |
| --- | --- |
| `composables/useSharedList.ts` | VueFire `onSnapshot` on `sharedLists/{id}`; exposes `view`, `pending`, `notFound` |
| `composables/useCollabApi.ts` | Authenticated `$fetch` wrapper, error toasts (`utils/collabErrorMessage.ts`) |
| `composables/useUserDocument.ts` | Resolves lists; private add/remove unchanged; shared paths call collab API |
| `domain/collab/pointers.ts` | Map shared items → `UserMovie` rows; member order for avatars |
| `pages/lists/c/[sharedListId].vue` | Route: resolve pointer by `sharedListId`, render `ListDetailPage` |
| `pages/lists/join/[token].vue` | Invite accept landing |

### List detail UI (`components/ListDetailPage.vue`)

Branches on `list.kind === "shared"`:

- **Title row:** display name from shared view; `[n titles]` muted; **`[Shared]`** in accent (`text-primary`); member avatars via `SharedListChrome` (`show-badge="false"`, larger sizes).
- **View mode actions** (order): Invite → People on this list → Share → Edit list (owner gates first/third). Editors also see **Leave**. Share / invite / people are **hidden in edit mode**.
- **Edit mode:** Done, Duplicate list, Delete list (owner). Duplicate and delete are **edit mode only** for both shared and custom lists.
- **Narrow screens (`max-width: 499px`):** action buttons use a **two-column grid** and full-width buttons.
- **Rows:** remove title via collab API; seen toggle uses personal `seenKeys`; bookmark picker uses `ListPickerOverlay` + `ListPickerSharedSync` for other shared lists.
- **Activity:** `CollabActivityPanel` — last 10 events, collapsible.
- **Push (planned):** Web Push when other members edit the list; see [`collab-push-notifications.md`](./collab-push-notifications.md).

### List cards (`components/MovieCollectionCard.vue`)

Shared lists: **`[Shared]`** after the title (accent), title count from shared snapshot, member `UAvatarGroup` on the subline (no outline badge).

### Modals

- `CollabInviteModal` — invite link / rotate
- `CollabMembersModal` — roster, kick, transfer ownership
- Convert flow for private lists reuses invite copy via convert modal on `ListDetailPage`

### Library backup

- **Export:** Owner exports full items; editor exports **reference only** (warning in `LibraryBackupExportModal`).
- **Import:** References restore pointers; owner full payload **forks** to a new private list (`domain/collab/backupPlan.ts`, `domain/library-backup/*`).
- Never bulk-write `sharedLists` from import.

## Permissions (summary)

| Action | Owner | Editor |
| --- | --- | --- |
| Add/remove titles, rename | ✓ | ✓ |
| Invite / rotate link | ✓ | ✗ |
| Kick, delete list | ✓ | ✗ |
| Transfer ownership | ✓ | ✗ |
| Leave | After transfer if others remain | ✓ |
| Clone / duplicate to private | ✓ | ✓ |
| Personal seen | ✓ | ✓ |

## i18n and legal

Strings live in `i18n/locales/{en,de,hu}.json` under `lists.collab.*` and related keys. Privacy copy for collaborative data and activity is in `pages/legal.vue` (must stay in sync when collection or processors change). Planned collab push adds FCM tokens and Google as a processor — see [`collab-push-notifications.md`](./collab-push-notifications.md).

## Testing

- `domain/collab/*.test.ts` — pure domain (caps, mutate, parse, backup)
- `server/utils/inviteToken.test.ts`
- `utils/collabErrorMessage.test.ts`
- User-document and library-backup tests cover pointer migration and import rules

Run the project’s usual unit test command after touching collab domain or backup paths.

## Related files (quick index)

```
types/collab.ts, types/list.ts
domain/collab/
server/api/collab/
server/utils/collabLists.ts, collabHttp.ts, inviteToken.ts
composables/useSharedList.ts, useCollabApi.ts
components/ListDetailPage.vue, SharedListChrome.vue, Collab*.vue
pages/lists/c/, pages/lists/join/
firestore.rules
```