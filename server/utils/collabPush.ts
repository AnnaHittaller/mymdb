import type { H3Event } from "h3";
import { getMessaging, type MulticastMessage } from "firebase-admin/messaging";
import type { CollabPushIntent } from "../../domain/collab/pushIntent";
import { collabPushBody, collabPushPath, collabPushTitle } from "../../domain/collab/pushIntent";
import { catalogKeysForActivityLocalization } from "../../domain/collab/activityItemTitles";
import { appLocaleToTmdbLanguage, normalizeAppLocale, type AppLocale } from "../../domain/locale/appLocale";
import type { MediaType } from "../../types/catalog";
import { getFirebaseAdminApp } from "./firebaseAdminApp";
import { useAdminFirestore } from "./adminFirestore";
import { NOTIFICATION_BADGE_PATH, NOTIFICATION_ICON_PATH } from "../../constants/notificationIcons";
import { collabPushTranslate } from "./collabPushI18n";
import { deleteFcmTokenHash, listFcmTokens } from "./fcmTokens";
import { publicAppOrigin } from "./publicAppOrigin";
import { fetchTmdbMovie } from "./tmdbMovie";
import { fetchTmdbTv } from "./tmdbTv";

function titlesForLocale(
	intent: CollabPushIntent,
	locale: AppLocale,
	cache: Map<AppLocale, Promise<Record<string, string>>>,
): Promise<Record<string, string>> {
	const cached = cache.get(locale);
	if (cached) return cached;
	const pending = lookupTitles(intent, locale);
	cache.set(locale, pending);
	return pending;
}

async function lookupTitles(intent: CollabPushIntent, locale: AppLocale): Promise<Record<string, string>> {
	const event = intent.activityEvent;
	if (!event || (event.type !== "item_added" && event.type !== "item_removed")) return {};
	const language = appLocaleToTmdbLanguage(locale);
	const titles: Record<string, string> = {};
	await Promise.all(catalogKeysForActivityLocalization([event], intent.listItems ?? []).map(async (key) => {
		const split = key.indexOf(":");
		const mediaType = key.slice(0, split) as MediaType;
		const id = key.slice(split + 1);
		try {
			const title = mediaType === "tv"
				? (await fetchTmdbTv(id, language))?.name
				: (await fetchTmdbMovie(id, language))?.title;
			if (typeof title === "string" && title.trim()) titles[key] = title;
		} catch (error) {
			console.error("collab push title lookup failed", error);
		}
	}));
	return titles;
}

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
		const origin = publicAppOrigin(event);
		const titlesByLocale = new Map<AppLocale, Promise<Record<string, string>>>();
		const outbound: Outbound[] = [];
		let skippedDisabled = 0;
		let skippedNoTokens = 0;
		let skippedEmptyBody = 0;
		await Promise.all(intent.recipients.map(async (uid) => {
			const [userSnap, tokens] = await Promise.all([
				db.collection("users").doc(uid).get(),
				listFcmTokens(db, uid),
			]);
			if (userSnap.data()?.collabPushEnabled !== true) {
				skippedDisabled += 1;
				return;
			}
			if (tokens.length === 0) {
				skippedNoTokens += 1;
				return;
			}
			const locale = normalizeAppLocale(userSnap.data()?.locale);
			const localizedTitles = await titlesForLocale(intent, locale, titlesByLocale);
			const t = collabPushTranslate(locale);
			const body = collabPushBody(intent, uid, t, localizedTitles);
			if (!body) {
				skippedEmptyBody += 1;
				return;
			}
			const path = collabPushPath(intent, uid);
			for (const stored of tokens) {
				outbound.push({ token: stored.token, hash: stored.hash, uid, locale, body, path });
			}
		}));
		console.info("collab push", {
			eventType: intent.eventType,
			origin,
			recipients: intent.recipients.length,
			skippedDisabled,
			skippedNoTokens,
			skippedEmptyBody,
			outbound: outbound.length,
		});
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
			const payload: MulticastMessage = {
				tokens: group.map((entry) => entry.token),
				data: {
					title,
					body: sample.body,
					sharedListId: intent.sharedListId,
					eventType: intent.eventType,
					at: intent.at,
					path: sample.path,
				},
				webpush: {
					notification: {
						title,
						body: sample.body,
						icon: `${origin}${NOTIFICATION_ICON_PATH}`,
						badge: `${origin}${NOTIFICATION_BADGE_PATH}`,
						tag: `collab:${intent.sharedListId}`,
					},
					headers: { Urgency: "high", TTL: "86400" },
				},
			};
			let response = await messaging.sendEachForMulticast(payload);
			const quotaBlocked = response.successCount === 0
				&& response.responses.some((entry) => entry.error?.code === "messaging/quota-exceeded");
			if (quotaBlocked) {
				await new Promise((resolve) => setTimeout(resolve, 500));
				response = await messaging.sendEachForMulticast(payload);
			}
			const failureCodes = response.responses
				.map((entry) => entry.error?.code)
				.filter((code): code is string => Boolean(code));
			console.info("collab push send", {
				successCount: response.successCount,
				failureCount: response.failureCount,
				failureCodes,
			});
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
