import { clientsClaim, skipWaiting } from "@vite-pwa/workbox-swkit/core";
import { ExpirationPlugin } from "@vite-pwa/workbox-swkit/expiration";
import { cleanupOutdatedCaches, precacheAndRoute } from "@vite-pwa/workbox-swkit/precaching";
import { registerRoute } from "@vite-pwa/workbox-swkit/routing";
import { CacheFirst, NetworkOnly } from "@vite-pwa/workbox-swkit/strategies";
import { NOTIFICATION_BADGE_PATH, NOTIFICATION_ICON_PATH } from "../constants/notificationIcons";
import { collabPushNotice, type CollabPushNotice } from "../domain/collab/collabPushPayload";

type ServiceWorkerManifest = Array<string | { url: string; revision: string | null }>;

// Nuxt typechecks this file with the DOM lib, so `self` is `Window`.
// The PWA build still needs the literal `self.__WB_MANIFEST`.
declare const self: ServiceWorkerGlobalScope & {
	__WB_MANIFEST: ServiceWorkerManifest;
};

const worker = self;

function pushPath(notification: Notification): string {
	const data = notification.data as { path?: string } | undefined;
	const path = data?.path;
	if (typeof path === "string" && path.startsWith("/") && !path.startsWith("//")) return path;
	return "";
}

function readPushJson(event: PushEvent): unknown {
	if (!event.data) return undefined;
	try {
		return event.data.json();
	} catch {
		return undefined;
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

// Chrome shows a generic background-update notice unless this handler calls showNotification.
worker.addEventListener("push", (event) => {
	const notice = collabPushNotice(readPushJson(event));
	event.waitUntil((async () => {
		await worker.registration.showNotification(notice.title, noticeOptions(notice));
		await notifyOpenClients(notice).catch(() => undefined);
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
