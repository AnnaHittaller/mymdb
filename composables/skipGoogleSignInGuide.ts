const SKIP_GOOGLE_SIGN_IN_GUIDE_KEY = "mymdb_skip_google_sign_in_guide";

function withLocalStorage<T>(fallback: T, useStorage: (storage: Storage) => T): T {
	if (!import.meta.client) return fallback;
	try {
		return useStorage(localStorage);
	} catch {
		return fallback;
	}
}

export function readSkipGoogleGuide(): boolean {
	return withLocalStorage(false, (storage) => storage.getItem(SKIP_GOOGLE_SIGN_IN_GUIDE_KEY) === "1");
}

export function setSkipGoogleGuide(): void {
	withLocalStorage(undefined, (storage) => {
		storage.setItem(SKIP_GOOGLE_SIGN_IN_GUIDE_KEY, "1");
	});
}

export function clearSkipGoogleGuide(): void {
	withLocalStorage(undefined, (storage) => {
		storage.removeItem(SKIP_GOOGLE_SIGN_IN_GUIDE_KEY);
	});
}
