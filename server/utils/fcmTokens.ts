import type { Firestore } from "firebase-admin/firestore";
import { MAX_FCM_TOKENS_PER_USER, fcmTokenHash } from "../../domain/push/fcmToken";

export const FCM_TOKEN_INDEX = "fcmTokenIndex";

function tokenCollection(db: Firestore, uid: string) {
	return db.collection("users").doc(uid).collection("fcmTokens");
}

export async function registerFcmToken(
	db: Firestore,
	uid: string,
	token: string,
	userAgent: string | undefined,
): Promise<void> {
	const hash = fcmTokenHash(token);
	const indexRef = db.collection(FCM_TOKEN_INDEX).doc(hash);
	const ownRef = tokenCollection(db, uid).doc(hash);
	await db.runTransaction(async (transaction) => {
		const index = await transaction.get(indexRef);
		const previousUid = index.exists ? String(index.data()?.uid ?? "") : "";
		const existing = await transaction.get(tokenCollection(db, uid).orderBy("updatedAt", "asc"));
		if (previousUid && previousUid !== uid) {
			transaction.delete(tokenCollection(db, previousUid).doc(hash));
		}
		const alreadyStored = existing.docs.some((doc) => doc.id === hash);
		if (!alreadyStored && existing.size >= MAX_FCM_TOKENS_PER_USER) {
			const overflow = existing.size - (MAX_FCM_TOKENS_PER_USER - 1);
			for (const doc of existing.docs.slice(0, overflow)) {
				transaction.delete(doc.ref);
				transaction.delete(db.collection(FCM_TOKEN_INDEX).doc(doc.id));
			}
		}
		const now = new Date().toISOString();
		transaction.set(ownRef, {
			token,
			updatedAt: now,
			...(userAgent ? { userAgent } : {}),
		});
		transaction.set(indexRef, { uid, updatedAt: now });
	});
}

export async function deleteFcmToken(db: Firestore, uid: string, token: string): Promise<void> {
	const hash = fcmTokenHash(token);
	const indexRef = db.collection(FCM_TOKEN_INDEX).doc(hash);
	await db.runTransaction(async (transaction) => {
		const index = await transaction.get(indexRef);
		const owner = index.exists ? String(index.data()?.uid ?? "") : "";
		if (owner === uid) transaction.delete(indexRef);
		transaction.delete(tokenCollection(db, uid).doc(hash));
	});
}

export async function deleteFcmTokenHash(db: Firestore, uid: string, hash: string): Promise<void> {
	const indexRef = db.collection(FCM_TOKEN_INDEX).doc(hash);
	const batch = db.batch();
	batch.delete(tokenCollection(db, uid).doc(hash));
	const index = await indexRef.get();
	if (String(index.data()?.uid ?? "") === uid) batch.delete(indexRef);
	await batch.commit();
}

export type StoredFcmToken = { hash: string; token: string };

export async function listFcmTokens(db: Firestore, uid: string): Promise<StoredFcmToken[]> {
	const snap = await tokenCollection(db, uid).get();
	return snap.docs.flatMap((doc) => {
		const token = doc.data()?.token;
		return typeof token === "string" && token ? [{ hash: doc.id, token }] : [];
	});
}
