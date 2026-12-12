/**
 * Deletes share snapshots in Firestore `publishedLists` older than 60 days.
 *
 * Requires `.env` with FIREBASE_PROJECTID and GOOGLE_APPLICATION_CREDENTIALS
 * (same service account as local SSR / Admin SDK).
 *
 * Usage:
 *   npm run purge:published-lists
 *   npm run purge:published-lists -- --dry-run
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve, dirname, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");
const dryRun = process.argv.includes("--dry-run");

const jiti = createJiti(import.meta.url);
const { shouldPurgePublishedListSnapshot } = await jiti.import(
	resolve(root, "domain/share/publishedListExpiry.ts"),
);
const { PUBLISHED_LISTS_COLLECTION } = await jiti.import(resolve(root, "types/share.ts"));

function loadServiceAccount() {
	const rawPath = process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();
	if (!rawPath) {
		throw new Error("Set GOOGLE_APPLICATION_CREDENTIALS in .env (path to service account JSON).");
	}
	const path = isAbsolute(rawPath) ? rawPath : resolve(root, rawPath);
	if (!existsSync(path)) {
		throw new Error(`Service account file not found: ${path}`);
	}
	return JSON.parse(readFileSync(path, "utf8"));
}

const serviceAccount = loadServiceAccount();
const projectId =
	process.env.FIREBASE_PROJECTID?.trim() || serviceAccount.project_id?.trim() || "";
if (!projectId) {
	throw new Error("Set FIREBASE_PROJECTID in .env or use a service account JSON with project_id.");
}

initializeApp({
	credential: cert(serviceAccount),
	projectId,
});

const db = getFirestore();
const snapshot = await db.collection(PUBLISHED_LISTS_COLLECTION).get();

let scanned = 0;
let purged = 0;

for (const doc of snapshot.docs) {
	scanned += 1;
	if (!shouldPurgePublishedListSnapshot(doc.data())) {
		continue;
	}
	purged += 1;
	if (dryRun) {
		console.log(`[dry-run] would delete ${doc.id}`);
		continue;
	}
	await doc.ref.delete();
	console.log(`deleted ${doc.id}`);
}

console.log(
	dryRun
		? `Dry run: ${purged} of ${scanned} published list(s) would be deleted.`
		: `Deleted ${purged} of ${scanned} published list(s).`,
);