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

function dataField(data: Record<string, string> | undefined, key: string): string {
	const value = data?.[key];
	return typeof value === "string" ? value : "";
}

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
	onBackgroundMessage(messaging, (payload) => {
		const data = payload.data;
		const title = dataField(data, "title") || "MyMDb";
		const body = dataField(data, "body");
		const listId = dataField(data, "sharedListId");
		const path = dataField(data, "path");
		return worker.registration.showNotification(title, {
			body: body || undefined,
			tag: listId ? `collab:${listId}` : "collab",
			icon: `${worker.location.origin}/pwa-192x192.png`,
			data: { path, sharedListId: listId },
		});
	});
}
