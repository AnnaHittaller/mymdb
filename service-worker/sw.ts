import { clientsClaim, skipWaiting } from "@vite-pwa/workbox-swkit/core";
import { ExpirationPlugin } from "@vite-pwa/workbox-swkit/expiration";
import { cleanupOutdatedCaches, precacheAndRoute } from "@vite-pwa/workbox-swkit/precaching";
import { registerRoute } from "@vite-pwa/workbox-swkit/routing";
import { CacheFirst, NetworkOnly } from "@vite-pwa/workbox-swkit/strategies";
import { NOTIFICATION_BADGE_PATH, NOTIFICATION_ICON_PATH } from "../constants/notificationIcons";
import { collabPushNotice, type CollabPushNotice } from "../domain/collab/collabPushPayload";
import {
	PUSH_DEBUG_WORKER_MARK,
	parsePushPayloadText,
	savePushDebugEvent,
} from "../domain/collab/pushDebugLog";

type ServiceWorkerManifest = Array<string | { url: string; revision: string | null }>;

// Nuxt typechecks this file with the DOM lib, so `self` is `Window`.
// The PWA build still needs the literal `self.__WB_MANIFEST`.
declare const self: ServiceWorkerGlobalScope & {
	__WB_MANIFEST: ServiceWorkerManifest;
};

const worker = self;

function pushPath(notification: Notification): string {
	const data = notification.data as { path?: string; FCM_MSG?: { data?: { path?: string } } } | undefined;
	const path = data?.path ?? data?.FCM_MSG?.data?.path;
	if (typeof path === "string" && path.startsWith("/") && !path.startsWith("//")) return path;
	return "";
}

function readPushPayload(event: PushEvent): { hadData: boolean; rawText: string; json: unknown; parseError: string } {
	if (!event.data) {
		return { hadData: false, rawText: "", json: undefined, parseError: "" };
	}
	try {
		const rawText = event.data.text();
		const parsed = parsePushPayloadText(rawText);
		return { hadData: true, rawText, json: parsed.json, parseError: parsed.parseError };
	} catch (error) {
		return {
			hadData: true,
			rawText: "",
			json: undefined,
			parseError: error instanceof Error ? error.message : "push data read failed",
		};
	}
}

function noticeOptions(notice: CollabPushNotice): NotificationOptions {
	const options: NotificationOptions = {
		tag: notice.listId ? `collab:${notice.listId}` : "collab",
		icon: `${worker.location.origin}${NOTIFICATION_ICON_PATH}`,
		badge: `${worker.location.origin}${NOTIFICATION_BADGE_PATH}`,
		data: { path: notice.path, sharedListId: notice.listId },
	};
	if (notice.body) options.body = notice.body;
	return options;
}

async function notifyOpenClients(notice: CollabPushNotice): Promise<void> {
	const clients = await worker.clients.matchAll({ type: "window", includeUncontrolled: true });
	await Promise.all(clients.map((client) => client.postMessage({
		messageType: "collab-push",
		title: notice.title,
		body: notice.body,
		sharedListId: notice.listId,
		path: notice.path,
	})));
}

// Chrome shows "This site has been updated in the background" when a push
// settles without showNotification. FCM webpush.fcmOptions.link without a
// display payload is that path — send data + webpush.notification only, and
// keep this waitUntil on showNotification alone.
worker.addEventListener("message", (event) => {
	if (event.data !== "mymdb-push-debug-ping") return;
	event.source?.postMessage({
		messageType: "mymdb-push-debug-pong",
		mark: PUSH_DEBUG_WORKER_MARK,
		script: worker.location.href,
	});
});

worker.addEventListener("push", (event) => {
	const payload = readPushPayload(event);
	const notice = collabPushNotice(payload.json);
	event.waitUntil((async () => {
		let showOk = false;
		let showError = "";
		try {
			await worker.registration.showNotification(notice.title, noticeOptions(notice));
			showOk = true;
			await notifyOpenClients(notice).catch(() => undefined);
		} catch (error) {
			showError = error instanceof Error ? error.message : "showNotification failed";
			throw error;
		} finally {
			await savePushDebugEvent({
				at: new Date().toISOString(),
				hadData: payload.hadData,
				rawText: payload.rawText.slice(0, 8_000),
				parseError: payload.parseError,
				noticeTitle: notice.title,
				noticeBody: notice.body,
				showOk,
				showError,
			}).catch(() => undefined);
		}
	})());
});

worker.addEventListener("notificationclick", (event) => {
	event.notification.close();
	const path = pushPath(event.notification);
	if (!path) return;
	event.waitUntil((async () => {
		const url = new URL(path, worker.location.origin).href;
		const clients = await worker.clients.matchAll({ type: "window", includeUncontrolled: true });
		const client = clients.find((entry) => entry.url.startsWith(worker.location.origin));
		if (client && "navigate" in client && typeof client.navigate === "function") {
			await client.navigate(url);
			if ("focus" in client && typeof client.focus === "function") await client.focus();
			return;
		}
		await worker.clients.openWindow(url);
	})());
});

skipWaiting();
clientsClaim();
cleanupOutdatedCaches();
// The PWA build replaces this exact expression with the precache list.
precacheAndRoute(self.__WB_MANIFEST);

registerRoute(
	({ url }) => url.pathname.startsWith("/api/_nuxt_icon"),
	new CacheFirst({
		cacheName: "mymdb-nuxt-icons",
		plugins: [
			new ExpirationPlugin({
				maxEntries: 256,
				maxAgeSeconds: 60 * 60 * 24 * 30,
			}),
		],
	}),
);

registerRoute(
	({ url }) => url.pathname.startsWith("/api/"),
	new NetworkOnly(),
);

registerRoute(
	({ request }) => request.mode === "navigate",
	new NetworkOnly(),
);
