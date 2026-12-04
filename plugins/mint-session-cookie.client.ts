import { onIdTokenChanged, type Auth, type User } from "firebase/auth";
import { idTokenNeedsForceRefresh } from "~/utils/sessionCookieMint";

export default defineNuxtPlugin({
	name: "mymdb-mint-session-cookie",
	enforce: "post",
	setup(nuxtApp) {
		const auth = nuxtApp.$firebaseAuth as Auth | undefined;
		if (!auth) return;
		attachSessionCookieMint(auth);
	},
});

/**
 * Replaces nuxt-vuefire's mint plugin.
 * That plugin calls getIdToken(true) on every onIdTokenChanged, and a forced
 * refresh emits onIdTokenChanged again, so a signed-in PWA posts /api/__session
 * about once a second.
 */
export function attachSessionCookieMint(auth: Auth): () => void {
	let inFlight: Promise<void> | null = null;
	let queued: User | null | undefined;
	let lastPostedToken: string | undefined;

	async function mint(user: User | null): Promise<void> {
		if (inFlight) {
			queued = user;
			return inFlight;
		}
		inFlight = postSession(user).catch((error: unknown) => {
			console.error("[session] cookie sync failed", error);
		}).finally(() => {
			inFlight = null;
			if (queued === undefined) return;
			const next = queued;
			queued = undefined;
			void mint(next);
		});
		return inFlight;
	}

	async function postSession(user: User | null) {
		if (!user) {
			if (lastPostedToken === undefined) return;
			await $fetch("/api/__session", {
				method: "POST",
				body: { token: null },
			});
			lastPostedToken = undefined;
			return;
		}

		let token = await user.getIdToken(false);
		if (idTokenNeedsForceRefresh(token)) {
			token = await user.getIdToken(true);
		}
		if (token === lastPostedToken) return;
		try {
			await postToken(token);
			lastPostedToken = token;
		} catch (error) {
			// VueFire returns 301 when the ID token is older than 5 minutes and does not set the cookie.
			if (statusCode(error) !== 301) return;
			const fresh = await user.getIdToken(true);
			if (fresh === token || fresh === lastPostedToken) return;
			await postToken(fresh);
			lastPostedToken = fresh;
		}
	}

	function postToken(token: string) {
		return $fetch("/api/__session", {
			method: "POST",
			body: { token },
			redirect: "error",
		});
	}

	return onIdTokenChanged(auth, (user) => {
		void mint(user);
	});
}

function statusCode(error: unknown): number | undefined {
	if (!error || typeof error !== "object" || !("statusCode" in error)) return undefined;
	const code = (error as { statusCode?: unknown }).statusCode;
	return typeof code === "number" ? code : undefined;
}
