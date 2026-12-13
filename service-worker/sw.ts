import { clientsClaim, skipWaiting } from "@vite-pwa/workbox-swkit/core";
import { ExpirationPlugin } from "@vite-pwa/workbox-swkit/expiration";
import { cleanupOutdatedCaches, precacheAndRoute } from "@vite-pwa/workbox-swkit/precaching";
import { registerRoute } from "@vite-pwa/workbox-swkit/routing";
import { CacheFirst, NetworkOnly } from "@vite-pwa/workbox-swkit/strategies";

const worker = self as unknown as ServiceWorkerGlobalScope & {
	__WB_MANIFEST: Array<string | { url: string; revision: string | null }>;
};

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

function pushPath(notification: Notification): string {
	const data = notification.data as { path?: string; FCM_MSG?: { data?: { path?: string } } } | undefined;
	const path = data?.path ?? data?.FCM_MSG?.data?.path;
	if (typeof path === "string" && path.startsWith("/") && !path.startsWith("//")) return path;
	return "";
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
	return value !== null && typeof value === "object" && !Array.isArray(value)
		? value as Record<string, unknown>
		: undefined;
}

function textField(value: unknown): string {
	return typeof value === "string" ? value : "";
}

function collabNotice(raw: unknown): { title: string; body: string; listId: string; path: string } {
	const payload = asRecord(raw) ?? {};
	const fcm = asRecord(payload.FCM_MSG) ?? payload;
	const nested = asRecord(fcm.data);
	const data = nested ?? fcm;
	const inner = asRecord(data.data) ?? data;
	const notification = asRecord(fcm.notification) ?? asRecord(data.notification) ?? asRecord(payload.notification);
	return {
		title: textField(inner.title) || textField(data.title) || textField(notification?.title) || "MyMDb",
		body: textField(inner.body) || textField(data.body) || textField(notification?.body),
		listId: textField(inner.sharedListId) || textField(data.sharedListId),
		path: textField(inner.path) || textField(data.path),
	};
}

function readPushPayload(event: PushEvent): unknown {
	if (!event.data) return undefined;
	try {
		return event.data.json();
	} catch {
		return undefined;
	}
}

async function showCollabNotice(notice: { title: string; body: string; listId: string; path: string }): Promise<void> {
	await worker.registration.showNotification(notice.title, {
		body: notice.body || undefined,
		tag: notice.listId ? `collab:${notice.listId}` : "collab",
		icon: `${worker.location.origin}/pwa-192x192.png`,
		renotify: true,
		data: { path: notice.path, sharedListId: notice.listId },
	});
}

async function notifyOpenClients(notice: { title: string; body: string; listId: string; path: string }): Promise<void> {
	const clients = await worker.clients.matchAll({ type: "window", includeUncontrolled: true });
	await Promise.all(clients.map((client) => client.postMessage({
		messageType: "collab-push",
		title: notice.title,
		body: notice.body,
		sharedListId: notice.listId,
		path: notice.path,
	})));
}

// Chrome shows "This site has been updated in the background" unless
// showNotification is tied to this event's waitUntil. Parse JSON
// synchronously — awaiting event.data.text() can miss that window.
worker.addEventListener("push", (event) => {
	const notice = collabNotice(readPushPayload(event));
	event.waitUntil(Promise.all([
		showCollabNotice(notice),
		notifyOpenClients(notice),
	]));
});

// Move an already-open window to the list; otherwise open one.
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
