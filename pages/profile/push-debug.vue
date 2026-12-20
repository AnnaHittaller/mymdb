<script setup lang="ts">
import { NOTIFICATION_BADGE_PATH, NOTIFICATION_ICON_PATH } from "~/constants/notificationIcons";
import {
	clearPushDebugEvents,
	listPushDebugEvents,
	PUSH_DEBUG_WORKER_MARK,
	type PushDebugEvent,
} from "~/domain/collab/pushDebugLog";

definePageMeta({
	middleware: "auth",
});

type WorkerRow = {
	scope: string;
	scriptURL: string;
	state: string;
	hasPushHandler: boolean;
	hasDebugMark: boolean;
	fetchError: string;
};

const loading = ref(true);
const permission = ref("unknown");
const subscriptionEndpoint = ref("");
const controllerScript = ref("");
const workerPong = ref("");
const workers = ref<WorkerRow[]>([]);
const events = ref<PushDebugEvent[]>([]);
const actionError = ref("");
const testShown = ref(false);

function workerState(registration: ServiceWorkerRegistration): string {
	return registration.active?.state
		|| registration.waiting?.state
		|| registration.installing?.state
		|| "none";
}

function scriptUrl(registration: ServiceWorkerRegistration): string {
	return registration.active?.scriptURL
		|| registration.waiting?.scriptURL
		|| registration.installing?.scriptURL
		|| "";
}

async function inspectWorker(registration: ServiceWorkerRegistration): Promise<WorkerRow> {
	const url = scriptUrl(registration);
	if (!url) {
		return {
			scope: registration.scope,
			scriptURL: "",
			state: workerState(registration),
			hasPushHandler: false,
			hasDebugMark: false,
			fetchError: "No script URL",
		};
	}
	try {
		const response = await fetch(url, { cache: "reload" });
		const source = await response.text();
		return {
			scope: registration.scope,
			scriptURL: url,
			state: workerState(registration),
			hasPushHandler: source.includes("showNotification") && source.includes("push"),
			hasDebugMark: source.includes(PUSH_DEBUG_WORKER_MARK) || source.includes("mymdb-push-debug-ping"),
			fetchError: response.ok ? "" : `${response.status}`,
		};
	} catch (error) {
		return {
			scope: registration.scope,
			scriptURL: url,
			state: workerState(registration),
			hasPushHandler: false,
			hasDebugMark: false,
			fetchError: error instanceof Error ? error.message : "Could not fetch worker script",
		};
	}
}

function pingActiveWorker(registration: ServiceWorkerRegistration): Promise<string> {
	const active = registration.active;
	if (!active) return Promise.resolve("");
	return new Promise((resolve) => {
		const timer = window.setTimeout(() => {
			navigator.serviceWorker.removeEventListener("message", onMessage);
			resolve("");
		}, 2_000);
		function onMessage(event: MessageEvent) {
			const data = event.data as { messageType?: string; mark?: string; script?: string } | null;
			if (data?.messageType !== "mymdb-push-debug-pong") return;
			window.clearTimeout(timer);
			navigator.serviceWorker.removeEventListener("message", onMessage);
			resolve(`${data.mark ?? ""} ${data.script ?? ""}`.trim());
		}
		navigator.serviceWorker.addEventListener("message", onMessage);
		active.postMessage("mymdb-push-debug-ping");
	});
}

async function refresh() {
	loading.value = true;
	actionError.value = "";
	testShown.value = false;
	try {
		permission.value = typeof Notification === "undefined" ? "unsupported" : Notification.permission;
		if (!("serviceWorker" in navigator)) {
			workers.value = [];
			controllerScript.value = "";
			subscriptionEndpoint.value = "";
			workerPong.value = "";
			events.value = await listPushDebugEvents().catch(() => []);
			return;
		}
		controllerScript.value = navigator.serviceWorker.controller?.scriptURL ?? "";
		const registrations = await navigator.serviceWorker.getRegistrations();
		workers.value = await Promise.all(registrations.map((registration) => inspectWorker(registration)));
		const ready = await navigator.serviceWorker.ready;
		workerPong.value = await pingActiveWorker(ready);
		const subscription = await ready.pushManager.getSubscription();
		subscriptionEndpoint.value = subscription?.endpoint ?? "";
		events.value = await listPushDebugEvents();
	} catch (error) {
		actionError.value = error instanceof Error ? error.message : "Could not refresh debug state.";
	} finally {
		loading.value = false;
	}
}

async function showTestNotification() {
	actionError.value = "";
	testShown.value = false;
	try {
		const registration = await navigator.serviceWorker.ready;
		await registration.showNotification("«Push debug»", {
			body: "If you can read this, showNotification works on this device.",
			tag: "collab:debug",
			icon: NOTIFICATION_ICON_PATH,
			badge: NOTIFICATION_BADGE_PATH,
			data: { path: "/profile/push-debug", sharedListId: "debug" },
		});
		testShown.value = true;
	} catch (error) {
		actionError.value = error instanceof Error ? error.message : "The test notification failed.";
	}
}

async function clearLog() {
	actionError.value = "";
	try {
		await clearPushDebugEvents();
		events.value = [];
	} catch (error) {
		actionError.value = error instanceof Error ? error.message : "Could not clear the debug log.";
	}
}

onMounted(() => {
	void refresh();
});
</script>

<template>
	<div class="min-w-0 max-w-full space-y-6">
		<StackBackButton />
		<Heading>Push debug</Heading>
		<p class="text-lg text-fg-muted">
			Hidden page for checking why a collaborative-list notification shows Chrome's generic update text.
			Open it on the same phone that receives the push.
		</p>
		<div class="flex flex-wrap gap-3">
			<UButton size="lg" :loading="loading" label="Refresh" @click="refresh" />
			<UButton size="lg" variant="outline" label="Show test notification" @click="showTestNotification" />
			<UButton size="lg" color="neutral" variant="outline" label="Clear log" @click="clearLog" />
		</div>
		<p v-if="actionError" class="text-lg text-fg-default">{{ actionError }}</p>
		<p v-if="testShown" class="text-lg text-fg-muted">The test notification was shown.</p>

		<section class="space-y-2">
			<h2 class="text-xl font-semibold">This browser</h2>
			<p>Notification permission: {{ permission }}</p>
			<p class="break-all">Controlling worker: {{ controllerScript || "none" }}</p>
			<p class="break-all">Active worker reply: {{ workerPong || "none" }}</p>
			<p class="break-all">Push subscription: {{ subscriptionEndpoint || "none" }}</p>
		</section>

		<section class="space-y-3">
			<h2 class="text-xl font-semibold">Service worker registrations</h2>
			<p v-if="workers.length === 0" class="text-fg-muted">No service worker registrations.</p>
			<ul v-else class="space-y-3">
				<li v-for="worker in workers" :key="worker.scope" class="rounded-lg border border-border-default p-3">
					<p class="break-all">{{ worker.scriptURL || "none" }}</p>
					<p>Scope: {{ worker.scope }}</p>
					<p>State: {{ worker.state }}</p>
					<p>Script contains push display code: {{ worker.hasPushHandler ? "yes" : "no" }}</p>
					<p>Script contains this debug build: {{ worker.hasDebugMark ? "yes" : "no" }}</p>
					<p v-if="worker.fetchError">Could not fetch worker script: {{ worker.fetchError }}</p>
				</li>
			</ul>
		</section>

		<section class="space-y-3">
			<h2 class="text-xl font-semibold">Last push events</h2>
			<p class="text-fg-muted">
				After a real push, reopen this page. The worker stores whether showNotification succeeded and the raw payload.
			</p>
			<p v-if="events.length === 0" class="text-fg-muted">No push events stored yet.</p>
			<ul v-else class="space-y-3">
				<li v-for="entry in events" :key="entry.id ?? entry.at" class="rounded-lg border border-border-default p-3">
					<p>{{ entry.at }}</p>
					<p>showNotification succeeded: {{ entry.showOk ? "yes" : "no" }}</p>
					<p v-if="entry.showError">showNotification error: {{ entry.showError }}</p>
					<p>Parsed title: {{ entry.noticeTitle }}</p>
					<p>Parsed body: {{ entry.noticeBody || "none" }}</p>
					<p>Push had data: {{ entry.hadData ? "yes" : "no" }}</p>
					<p v-if="entry.parseError">Payload parse error: {{ entry.parseError }}</p>
					<pre class="mt-2 overflow-x-auto whitespace-pre-wrap break-all text-sm text-fg-muted">{{ entry.rawText || "none" }}</pre>
				</li>
			</ul>
		</section>
	</div>
</template>
