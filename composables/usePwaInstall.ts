import { isIosLikeDevice, pwaInstallSurface } from "~/utils/pwaInstall";

type BeforeInstallPromptEvent = Event & {
	prompt: () => Promise<void>;
	userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

const BIP_WAIT_MS = 2_500;

const canPrompt = ref(false);
const standalone = ref(false);
const ios = ref(false);
const bipTimedOut = ref(false);

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let capturing = false;

function readStandalone(): boolean {
	return window.matchMedia("(display-mode: standalone)").matches
		|| window.matchMedia("(display-mode: minimal-ui)").matches
		|| Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
}

function startCapture() {
	if (!import.meta.client || capturing) return;
	capturing = true;
	ios.value = isIosLikeDevice(navigator.userAgent, navigator.platform, navigator.maxTouchPoints);
	standalone.value = readStandalone();
	window.matchMedia("(display-mode: standalone)").addEventListener("change", (event) => {
		if (event.matches) standalone.value = true;
	});
	window.addEventListener("beforeinstallprompt", (event) => {
		event.preventDefault();
		deferredPrompt = event as BeforeInstallPromptEvent;
		canPrompt.value = true;
	});
	window.addEventListener("appinstalled", () => {
		deferredPrompt = null;
		canPrompt.value = false;
		standalone.value = true;
	});
	window.setTimeout(() => {
		bipTimedOut.value = true;
	}, BIP_WAIT_MS);
}

export function usePwaInstall() {
	if (import.meta.client) {
		onMounted(startCapture);
	}

	const surface = computed(() => pwaInstallSurface({
		standalone: standalone.value,
		canPrompt: canPrompt.value,
		ios: ios.value,
		bipTimedOut: bipTimedOut.value,
	}));

	async function promptInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
		const event = deferredPrompt;
		if (!event) return "unavailable";
		deferredPrompt = null;
		canPrompt.value = false;
		await event.prompt();
		const { outcome } = await event.userChoice;
		if (outcome === "accepted") standalone.value = true;
		return outcome;
	}

	return {
		surface,
		ios,
		promptInstall,
	};
}
