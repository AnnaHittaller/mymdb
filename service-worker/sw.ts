import { clientsClaim, skipWaiting } from "@vite-pwa/workbox-swkit/core";
import { ExpirationPlugin } from "@vite-pwa/workbox-swkit/expiration";
import { cleanupOutdatedCaches, precacheAndRoute } from "@vite-pwa/workbox-swkit/precaching";
import { registerRoute } from "@vite-pwa/workbox-swkit/routing";
import { CacheFirst, NetworkOnly } from "@vite-pwa/workbox-swkit/strategies";
import { getApps, initializeApp } from "firebase/app";
import { getMessaging, onBackgroundMessage } from "firebase/messaging/sw";

declare const __MYMDB_FIREBASE_WEB_CONFIG__: {
	apiKey: string;
	authDomain: string;
	projectId: string;
	storageBucket: string;
	messagingSenderId: string;
	appId: string;
};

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
	const nested = asRecord(payload.data);
	const data = nested ?? payload;
	const inner = asRecord(data.data) ?? data;
	const notification = asRecord(payload.notification) ?? asRecord(data.notification);
	return {
		title: textField(inner.title) || textField(data.title) || textField(notification?.title) || "MyMDb",
		body: textField(inner.body) || textField(data.body) || textField(notification?.body),
		listId: textField(inner.sharedListId) || textField(data.sharedListId),
		path: textField(inner.path) || textField(data.path),
	};
}

async function showCollabNotice(raw: unknown): Promise<void> {
	const { title, body, listId, path } = collabNotice(raw);
	await worker.registration.showNotification(title, {
		body: body || undefined,
		tag: listId ? `collab:${listId}` : "collab",
		icon: `${worker.location.origin}/pwa-192x192.png`,
		data: { path, sharedListId: listId },
	});
}

// Chrome shows "This site has been updated in the background" if a push is
// received and no notification is shown during this event's waitUntil.
worker.addEventListener("push", (event) => {
	event.waitUntil((async () => {
		let raw: unknown;
		try {
			raw = event.data ? event.data.json() : undefined;
		} catch {
			raw = undefined;
		}
		await showCollabNotice(raw);
	})());
});

// Registered before Firebase so an open window is moved to the list route.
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

const firebaseWebConfig = __MYMDB_FIREBASE_WEB_CONFIG__;
if (firebaseWebConfig.apiKey && firebaseWebConfig.projectId && firebaseWebConfig.appId) {
	const app = getApps().find((entry) => entry.name === "mymdb-sw")
		?? initializeApp(firebaseWebConfig, "mymdb-sw");
	const messaging = getMessaging(app);
	onBackgroundMessage(messaging, (payload) => showCollabNotice(payload));
}
