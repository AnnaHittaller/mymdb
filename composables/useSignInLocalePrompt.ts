import { doc, getDoc } from "firebase/firestore";
import type { User } from "firebase/auth";
import {
	DEFAULT_APP_LOCALE,
	isAppLocale,
	normalizeAppLocale,
	type AppLocale,
} from "~/domain/locale/appLocale";
import { defaultUsername, ensureUserProfile } from "~/composables/userProfile";

function detectBrowserLocale(): AppLocale {
	if (typeof navigator === "undefined") return DEFAULT_APP_LOCALE;
	for (const raw of navigator.languages?.length ? navigator.languages : [navigator.language]) {
		const base = (raw.split("-")[0] ?? "").toLowerCase();
		if (isAppLocale(base)) return base;
	}
	return DEFAULT_APP_LOCALE;
}

export function shouldOfferLocaleAfterSignIn(wasNewUser: boolean, profileLocale: unknown): boolean {
	const browser = detectBrowserLocale();
	if (browser === DEFAULT_APP_LOCALE) return false;
	if (wasNewUser) return true;
	if (profileLocale === undefined || profileLocale === null || profileLocale === "") {
		return true;
	}
	return false;
}

export function useSignInLocalePrompt() {
	const db = useFirestore();
	const user = useCurrentUser();
	const userDocument = useUserDocument();
	const { locale, setLocale } = useI18n();
	const { changeLocale } = useLocaleProfileSync(userDocument);
	const open = ref(false);
	const loading = ref(false);
	const pendingDestination = ref("/");
	const suggestedLocale = ref<AppLocale>(detectBrowserLocale());
	const pendingNavigation = ref<(() => Promise<void>) | null>(null);
	const ignoreNextDismiss = ref(false);

	async function offerLocaleAfterSignIn(
		destination: string,
		wasNewUser: boolean,
		profileLocale: unknown,
	) {
		if (!shouldOfferLocaleAfterSignIn(wasNewUser, profileLocale)) {
			await navigateTo(destination, { replace: true });
			return;
		}
		suggestedLocale.value = detectBrowserLocale();
		pendingDestination.value = destination;
		open.value = true;
		pendingNavigation.value = async () => {
			await navigateTo(destination, { replace: true });
		};
	}

	async function finishAuthAndOfferLocale(
		user: User,
		email: string,
		destination: string,
		username?: string,
	) {
		const ref = doc(db, "users", user.uid);
		const wasNew = await ensureUserProfile(db, user, {
			username: username?.trim() || defaultUsername(user, email),
			email,
		});
		const profileLocale = (await getDoc(ref)).data()?.locale;
		await offerLocaleAfterSignIn(destination, wasNew, profileLocale);
	}

	async function confirmLocale(choice: AppLocale) {
		ignoreNextDismiss.value = true;
		loading.value = true;
		try {
			await changeLocale(choice);
			open.value = false;
			await pendingNavigation.value?.();
			pendingNavigation.value = null;
		} finally {
			loading.value = false;
			await nextTick();
			ignoreNextDismiss.value = false;
		}
	}

	function handleLocaleModalDismiss() {
		if (ignoreNextDismiss.value || loading.value) return;
		void keepEnglishAndContinue();
	}

	async function keepEnglishAndContinue() {
		loading.value = true;
		try {
			if (normalizeAppLocale(locale.value) !== DEFAULT_APP_LOCALE) {
				await setLocale(DEFAULT_APP_LOCALE);
			}
			if (user.value) {
				await userDocument.setLocale(DEFAULT_APP_LOCALE);
			}
			open.value = false;
			await pendingNavigation.value?.();
			pendingNavigation.value = null;
		} finally {
			loading.value = false;
		}
	}

	return {
		open,
		loading,
		suggestedLocale,
		offerLocaleAfterSignIn,
		finishAuthAndOfferLocale,
		confirmLocale,
		keepEnglishAndContinue,
		handleLocaleModalDismiss,
		detectBrowserLocale,
	};
}