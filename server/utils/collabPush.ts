import type { H3Event } from "h3";
import { getRequestURL } from "h3";
import { getMessaging, type MulticastMessage } from "firebase-admin/messaging";
import type { CollabPushIntent } from "../../domain/collab/pushIntent";
import { collabPushBody, collabPushPath, collabPushTitle } from "../../domain/collab/pushIntent";
import { normalizeAppLocale } from "../../domain/locale/appLocale";
import { getFirebaseAdminApp } from "./firebaseAdminApp";
import { useAdminFirestore } from "./adminFirestore";
import { collabPushTranslate } from "./collabPushI18n";
import { deleteFcmTokenHash, listFcmTokens } from "./fcmTokens";

const DROP_TOKEN_CODES = new Set([
	"messaging/registration-token-not-registered",
	"messaging/invalid-registration-token",
]);

type Outbound = {
	token: string;
	hash: string;
	uid: string;
	locale: string;
	body: string;
	path: string;
};

export async function notifyCollabPush(event: H3Event, intent: CollabPushIntent | null): Promise<void> {
	if (!intent) return;
	try {
		const db = useAdminFirestore(event);
		const origin = getRequestURL(event).origin.replace(/\/$/, "");
		const outbound: Outbound[] = [];
		await Promise.all(intent.recipients.map(async (uid) => {
			const [userSnap, tokens] = await Promise.all([
				db.collection("users").doc(uid).get(),
				listFcmTokens(db, uid),
			]);
			if (userSnap.data()?.collabPushEnabled !== true || tokens.length === 0) return;
			const locale = normalizeAppLocale(userSnap.data()?.locale);
			const t = collabPushTranslate(locale);
			const body = collabPushBody(intent, uid, t);
			if (!body) return;
			const path = collabPushPath(intent, uid);
			for (const stored of tokens) {
				outbound.push({ token: stored.token, hash: stored.hash, uid, locale, body, path });
			}
		}));
		if (outbound.length === 0) return;

		const groups = new Map<string, Outbound[]>();
		for (const message of outbound) {
			const key = `${message.locale}\n${message.body}\n${message.path}`;
			const group = groups.get(key);
			if (group) group.push(message);
			else groups.set(key, [message]);
		}

		const messaging = getMessaging(getFirebaseAdminApp(event));
		const title = collabPushTitle(intent.listName);
		for (const group of groups.values()) {
			const sample = group[0];
			if (!sample) continue;
			const link = `${origin}${sample.path}`;
			const payload: MulticastMessage = {
				tokens: group.map((entry) => entry.token),
				notification: { title, body: sample.body },
				data: {
					sharedListId: intent.sharedListId,
					eventType: intent.eventType,
					at: intent.at,
					path: sample.path,
				},
				webpush: {
					notification: {
						title,
						body: sample.body,
						tag: `collab:${intent.sharedListId}`,
						icon: `${origin}/pwa-192x192.png`,
					},
					fcmOptions: { link },
				},
			};
			let response = await messaging.sendEachForMulticast(payload);
			const quotaBlocked = response.successCount === 0
				&& response.responses.some((entry) => entry.error?.code === "messaging/quota-exceeded");
			if (quotaBlocked) {
				await new Promise((resolve) => setTimeout(resolve, 500));
				response = await messaging.sendEachForMulticast(payload);
			}
			await Promise.all(response.responses.map(async (entry, index) => {
				const code = entry.error?.code;
				const target = group[index];
				if (!target || !code || !DROP_TOKEN_CODES.has(code)) {
					if (code) console.error("collab push failed", code);
					return;
				}
				await deleteFcmTokenHash(db, target.uid, target.hash);
			}));
		}
	} catch (error) {
		console.error("collab push failed", error);
	}
}
