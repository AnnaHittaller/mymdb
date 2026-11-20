import { pathFromRedirect } from "~/utils/pathFromRedirect";

export const RETURN_PATH_STORAGE_KEY = "mymdb_return_path";

export function rememberReturnPath(path: string) {
	if (!import.meta.client) return;
	sessionStorage.setItem(RETURN_PATH_STORAGE_KEY, pathFromRedirect(path));
}

export function peekReturnPath(): string {
	if (!import.meta.client) return "";
	return pathFromRedirect(sessionStorage.getItem(RETURN_PATH_STORAGE_KEY), "");
}

export function clearReturnPath() {
	if (!import.meta.client) return;
	sessionStorage.removeItem(RETURN_PATH_STORAGE_KEY);
}
