# Expiring published list share links

Read-only share snapshots live in `publishedLists/{shareId}`. Each new document includes a Firestore **timestamp** field **`expireAt`** (60 days after creation). The Nitro API returns **404** for expired or legacy rows without `expireAt` on read, and deletes expired docs best-effort.

## Spark plan (no Firestore TTL)

Firestore **TTL policies require billing** (Blaze). On **Spark**, use the manual purge script instead of GCP Time-to-live.

From the repo root (loads `.env` — same `GOOGLE_APPLICATION_CREDENTIALS` and `FIREBASE_PROJECTID` as local dev):

```bash
npm run purge:published-lists -- --dry-run
npm run purge:published-lists
```

- **`--dry-run`** — lists document ids that would be removed; does not delete.
- Deletes rows where **`expireAt`** is in the past, or **`createdAt` + 60 days** for old rows without `expireAt`.

Run occasionally (for example monthly). Unopened expired links still stop working via the API even before you purge.

## Optional: Firestore TTL (Blaze / billing enabled)

If you upgrade the Firebase project, you can enable automatic deletion:

1. Delete stray test documents in **`publishedLists`** if needed.
2. Seed one document with field **`expireAt`** (timestamp) if the console field picker is empty.
3. [GCP → Firestore → Databases → (default) → Time-to-live](https://console.cloud.google.com/firestore/databases) → **Create policy**:
   - Collection group: `publishedLists`
   - Timestamp field: `expireAt`
   - Expiry offset: **0**, unit: **seconds** (or any unit — zero stays zero)
4. Or: `gcloud firestore fields ttls update expireAt --collection-group=publishedLists --enable-ttl`

TTL deletion is eventually consistent (~24h after `expireAt`). You can still use the purge script on Spark or alongside TTL.