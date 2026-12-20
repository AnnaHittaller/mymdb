import { getToken, isSupported, onMessage, type MessagePayload, type Messaging } from "firebase/messaging";
import { useCurrentUser, useFirebaseApp } from "vuefire";
import { offlineWriteToastCopy } from "~/composables/useOfflineReady";
import { NOTIFICATION_BADGE_PATH, NOTIFICATION_ICON_PATH } from "~/constants/notificationIcons";
import { isFirebaseHostingHost } from "~/utils/publicAppOrigin";

const DEVICE_KEY = "mymdb_collab_push_device";
const PROMPT_KEY = "mymdb_collab_push_prompt";
const NUDGE_KEY = "mymdb_collab_push_device_nudge";

let messageListenerAttached = false;
let swClickListening = false;
let nudged = false;
const toastTimers = new Map<string, ReturnType<typeof setTimeout>>();

export function markCollabPushPrompt() {
	if (!import.meta.client) return;
	sessionStorage.setItem(PROMPT_KEY, "1");
}

function safePath(value: unknown): string | null {
	if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) return null;
	return value;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
	return Promise.race([
		promise,
		new Promise<T>((_, reject) => {
			setTimeout(() => reject(new Error("timeout")), ms);
		}),
	]);
}

export function useCollabPush() {
	const userDocument = useUserDocument();
	const user = useCurrentUser();
	const route = useRoute();
	const firebaseApp = useFirebaseApp();
	const toast = useToast();
	const { t } = useI18n();
	const { isOffline } = useOfflineReady();
	const configuredVapidKey = useRuntimeConfig().public.firebaseVapidKey;
	const vapidKey = typeof configuredVapidKey === "string" ? configuredVapidKey : "";
	const promptOpen = useState("collab-push-prompt-open", () => false);
	const busy = useState("collab-push-busy", () => false);
	const deviceRegistered = useState("collab-push-device", () => false);
	const permission = useState<NotificationPermission | "unknown">("collab-push-permission", () => "unknown");
	const messagingReady = useState("collab-push-messaging", () => false);
	const ios = useState("collab-push-ios", () => false);

	function refreshDeviceState() {
		if (!import.meta.client) return;
		deviceRegistered.value = localStorage.getItem(DEVICE_KEY) === "1";
		permission.value = typeof Notification === "undefined" ? "denied" : Notification.permission;
	}

	async function authHeaders(): Promise<Record<string, string>> {
		const current = user.value;
		if (!current) return {};
		return { Authorization: `Bearer ${await current.getIdToken()}` };
	}

	async function messaging(): Promise<Messaging | null> {
		if (!import.meta.client || !vapidKey || !firebaseApp) return null;
		if (!(await isSupported())) return null;
		const { getMessaging } = await import("firebase/messaging");
		return getMessaging(firebaseApp);
	}

	function onFirebaseHostingOrigin(): boolean {
		return import.meta.client && isFirebaseHostingHost(location.hostname);
	}

	async function currentToken(): Promise<string | null> {
		if (onFirebaseHostingOrigin()) return null;
		const client = await messaging();
		if (!client || typeof Notification === "undefined" || Notification.permission !== "granted") return null;
		const registration = await withTimeout(navigator.serviceWorker.ready, 25_000);
		const token = await withTimeout(getToken(client, {
			vapidKey,
			serviceWorkerRegistration: registration,
		}), 25_000);
		return token || null;
	}

	async function registerToken(): Promise<boolean> {
		const token = await currentToken();
		if (!token) return false;
		await $fetch("/api/push/tokens", {
			method: "POST",
			body: { token },
			credentials: "include",
			headers: await authHeaders(),
		});
		localStorage.setItem(DEVICE_KEY, "1");
		deviceRegistered.value = true;
		permission.value = "granted";
		return true;
	}

	async function setEnabled(enabled: boolean): Promise<void> {
		await $fetch("/api/push/preferences", {
			method: "PUT",
			body: { enabled },
			credentials: "include",
			headers: await authHeaders(),
		});
	}

	function guardOffline(): boolean {
		if (!isOffline.value) return false;
		toast.add({ ...offlineWriteToastCopy(t), color: "neutral", duration: 8_000 });
		return true;
	}

	async function enableAccount() {
		if (busy.value || guardOffline()) return;
		if (onFirebaseHostingOrigin()) {
			toast.add({ title: t("profile.notificationsUnavailable"), color: "error" });
			return;
		}
		busy.value = true;
		try {
			const client = await messaging();
			if (!client || !vapidKey) {
				toast.add({ title: t("profile.notificationsUnavailable"), color: "error" });
				return;
			}
			const next = await Notification.requestPermission();
			permission.value = next;
			if (next !== "granted") {
				toast.add({ title: t("profile.notificationsDenied"), color: "neutral" });
				return;
			}
			const registered = await registerToken();
			if (!registered) {
				toast.add({ title: t("profile.notificationsUnavailable"), color: "error" });
				return;
			}
			await setEnabled(true);
			await ensureMessagingListener();
			promptOpen.value = false;
		} catch (error) {
			console.error(error);
			const title = error instanceof Error && error.message === "timeout"
				? t("profile.notificationsEnableTimeout")
				: t("profile.notificationsUnavailable");
			toast.add({ title, color: "error" });
		} finally {
			busy.value = false;
		}
	}

	async function disableAccount() {
		if (busy.value || guardOffline()) return;
		busy.value = true;
		try {
			await setEnabled(false);
		} catch (error) {
			console.error(error);
			toast.add({ title: t("profile.notificationsUnavailable"), color: "error" });
		} finally {
			busy.value = false;
		}
	}

	async function enableDevice() {
		await enableAccount();
	}

	async function disableDevice() {
		if (busy.value || guardOffline()) return;
		busy.value = true;
		try {
			const token = await currentToken();
			if (token) {
				await $fetch("/api/push/tokens", {
					method: "DELETE",
					body: { token },
					credentials: "include",
					headers: await authHeaders(),
				});
			}
			localStorage.removeItem(DEVICE_KEY);
			deviceRegistered.value = false;
		} catch (error) {
			console.error(error);
			toast.add({ title: t("profile.notificationsUnavailable"), color: "error" });
		} finally {
			busy.value = false;
		}
	}

	async function declinePrompt() {
		if (busy.value || guardOffline()) return;
		busy.value = true;
		try {
			await setEnabled(false);
			promptOpen.value = false;
			sessionStorage.removeItem(PROMPT_KEY);
		} catch (error) {
			console.error(error);
			toast.add({ title: t("profile.notificationsUnavailable"), color: "error" });
		} finally {
			busy.value = false;
		}
	}

	function maybePrompt() {
		if (!import.meta.client || !vapidKey || !userDocument.loaded.value) return;
		if (sessionStorage.getItem(PROMPT_KEY) !== "1") return;
		if (userDocument.collabPushEnabled.value !== undefined) {
			sessionStorage.removeItem(PROMPT_KEY);
			return;
		}
		sessionStorage.removeItem(PROMPT_KEY);
		promptOpen.value = true;
	}

	function maybeNudge() {
		if (nudged || !import.meta.client || !vapidKey || !messagingReady.value || !userDocument.loaded.value) return;
		if (onFirebaseHostingOrigin()) return;
		if (userDocument.collabPushEnabled.value !== true || deviceRegistered.value) return;
		if (permission.value === "denied") return;
		if (sessionStorage.getItem(NUDGE_KEY) === "1") return;
		nudged = true;
		sessionStorage.setItem(NUDGE_KEY, "1");
		toast.add({
			title: t("profile.notificationsEnable"),
			description: t("profile.notificationsHint"),
			duration: 8_000,
			actions: [{
				label: t("profile.notificationsEnable"),
				onClick: () => {
					void enableDevice();
				},
			}],
		});
	}

	function pushCopy(payload: MessagePayload): { title: string; body?: string } {
		const title = payload.notification?.title || payload.data?.title || t("profile.notifications");
		const body = payload.notification?.body || payload.data?.body;
		return { title, body: typeof body === "string" ? body : undefined };
	}

	function showForegroundToast(payload: MessagePayload) {
		const listId = payload.data?.sharedListId || "collab";
		const { title, body: description } = pushCopy(payload);
		const pending = toastTimers.get(listId);
		if (pending) clearTimeout(pending);
		toastTimers.set(listId, setTimeout(() => {
			toastTimers.delete(listId);
			toast.add({
				title,
				description,
				duration: 5_000,
			});
		}, 3_000));
	}

	async function showForegroundSystemNotification(payload: MessagePayload) {
		if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
		if (document.visibilityState !== "visible") return;
		const { title, body } = pushCopy(payload);
		const listId = payload.data?.sharedListId;
		try {
			const registration = await navigator.serviceWorker.ready;
			await registration.showNotification(title, {
				body: typeof body === "string" ? body : undefined,
				tag: typeof listId === "string" ? `collab:${listId}` : "collab",
				icon: NOTIFICATION_ICON_PATH,
				badge: NOTIFICATION_BADGE_PATH,
				data: payload.data,
			});
		} catch (error) {
			console.error("collab push foreground notification failed", error);
		}
	}

	async function ensureMessagingListener(): Promise<boolean> {
		const client = await messaging();
		messagingReady.value = Boolean(client);
		if (!client || messageListenerAttached) return Boolean(client);
		messageListenerAttached = true;
		onMessage(client, (payload) => {
			showForegroundToast(payload);
			void showForegroundSystemNotification(payload);
		});
		return true;
	}

	function start() {
		if (!import.meta.client) return;
		refreshDeviceState();
		void ensureMessagingListener();
		if (swClickListening || !navigator.serviceWorker) return;
		swClickListening = true;
		navigator.serviceWorker.addEventListener("message", (event) => {
			const data = event.data as {
				messageType?: string;
				title?: string;
				body?: string;
				sharedListId?: string;
				data?: { path?: string };
				path?: string;
			} | null;
			if (data?.messageType === "collab-push") {
				showForegroundToast({
					notification: { title: data.title, body: data.body },
					data: { sharedListId: data.sharedListId, path: data.path },
				} as MessagePayload);
				return;
			}
			if (data?.messageType !== "notification-clicked") return;
			const path = safePath(data.data?.path ?? data.path);
			if (path) void navigateTo(path);
		});
	}

	if (import.meta.client) {
		onMounted(() => {
			ios.value = /iPad|iPhone|iPod/.test(navigator.userAgent);
			refreshDeviceState();
			start();
			maybePrompt();
			maybeNudge();
		});
		watch(
			() => [userDocument.loaded.value, userDocument.collabPushEnabled.value, messagingReady.value, route.fullPath] as const,
			() => {
				void ensureMessagingListener();
				maybePrompt();
				maybeNudge();
			},
		);
		watch(user, () => {
			void ensureMessagingListener();
		});
	}

	return {
		promptOpen,
		busy,
		permission,
		deviceRegistered,
		messagingReady,
		vapidReady: computed(() => Boolean(vapidKey)),
		enabled: computed(() => userDocument.collabPushEnabled.value === true),
		iosHint: computed(() => ios.value),
		enableAccount,
		disableAccount,
		enableDevice,
		disableDevice,
		declinePrompt,
		clearDevice: async () => {
			try {
				const token = await currentToken();
				if (token) {
					await $fetch("/api/push/tokens", {
						method: "DELETE",
						body: { token },
						credentials: "include",
						headers: await authHeaders(),
					});
				}
			} catch (error) {
				console.error(error);
			} finally {
				if (import.meta.client) localStorage.removeItem(DEVICE_KEY);
				deviceRegistered.value = false;
			}
		},
	};
}
