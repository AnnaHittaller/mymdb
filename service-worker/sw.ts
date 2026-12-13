import { clientsClaim, skipWaiting } from "@vite-pwa/workbox-swkit/core";
import { ExpirationPlugin } from "@vite-pwa/workbox-swkit/expiration";
import { cleanupOutdatedCaches, precacheAndRoute } from "@vite-pwa/workbox-swkit/precaching";
import { registerRoute } from "@vite-pwa/workbox-swkit/routing";
import { CacheFirst, NetworkOnly } from "@vite-pwa/workbox-swkit/strategies";
import { collabPushNotice, type CollabPushNotice } from "../domain/collab/collabPushPayload";

const worker = self as unknown as ServiceWorkerGlobalScope & {
	__WB_MANIFEST: Array<string | { url: string; revision: string | null }>;
};

function pushPath(notification: Notification): string {
	const data = notification.data as { path?: string; FCM_MSG?: { data?: { path?: string } } } | undefined;
	const path = data?.path ?? data?.FCM_MSG?.data?.path;
	if (typeof path === "string" && path.startsWith("/") && !path.startsWith("//")) return path;
	return "";
}

function readPushPayload(event: PushEvent): unknown {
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
		icon: `${worker.location.origin}/pwa-192x192.png`,
		badge: `${worker.location.origin}/pwa-192x192.png`,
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
worker.addEventListener("push", (event) => {
	const notice = collabPushNotice(readPushPayload(event));
	event.waitUntil(
		worker.registration.showNotification(notice.title, noticeOptions(notice))
			.then(() => notifyOpenClients(notice).catch(() => undefined)),
	);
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
precacheAndRoute(worker.__WB_MANIFEST);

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
