import { doc, runTransaction, type Firestore } from "firebase/firestore";
import type { User } from "firebase/auth";
import type { UserDocumentData } from "~/domain/user-document/types";
import { DEFAULT_CATALOG_PREFS } from "~/domain/user-document/catalogPrefs";
import { DEFAULT_TRIGGER_WARNING_PREFS } from "~/domain/user-document/triggerWarningPrefs";
import { defaultSystemLists } from "~/domain/user-document/migrateV2";
import { SCHEMA_VERSION_V2 } from "~/domain/user-document/listConstants";

export function defaultUsername(user: User, email: string) {
	const fromName = user.displayName?.trim();
	if (fromName) return fromName;
	const local = email.split("@")[0]?.trim();
	return local || "user";
}

/** Ensures the Firestore client has an auth token before rules are evaluated. */
export async function waitForAuthToken(user: User) {
	await user.getIdToken();
}

/**
 * Creates `users/{uid}` only when the server document is absent.
 * The check and the write share one transaction, so a stale local cache cannot replace a saved library.
 * Returns true when this call created the document.
 */
export async function ensureUserProfile(
	db: Firestore,
	user: User,
	profile: Pick<UserDocumentData, "username" | "email"> & { theme?: string },
): Promise<boolean> {
	await waitForAuthToken(user);
	const ref = doc(db, "users", user.uid);
	return runTransaction(db, async (transaction) => {
		const existing = await transaction.get(ref);
		if (existing.exists()) {
			return false;
		}
		transaction.set(ref, {
			uid: user.uid,
			username: profile.username,
			email: profile.email,
			theme: profile.theme ?? "emerald",
			catalogPrefs: { ...DEFAULT_CATALOG_PREFS },
			triggerWarningPrefs: { ...DEFAULT_TRIGGER_WARNING_PREFS },
			schemaVersion: SCHEMA_VERSION_V2,
			lists: defaultSystemLists(),
			movies: [],
			seenKeys: [],
		} satisfies UserDocumentData);
		return true;
	});
}
