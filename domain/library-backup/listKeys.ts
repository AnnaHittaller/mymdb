import type { SystemListId, UserList } from "../../types/list";
import {
	LEGACY_FAVORITES_LIST_ID,
	MY_MOVIES_LIST_ID,
	WATCH_NEXT_LIST_ID,
} from "../user-document/listConstants";

const SYSTEM_LIST_IDS = new Set<string>([
	MY_MOVIES_LIST_ID,
	WATCH_NEXT_LIST_ID,
	LEGACY_FAVORITES_LIST_ID,
]);

export function systemBackupKey(systemListId: SystemListId): string {
	return `system:${systemListId}`;
}

export function customBackupKey(listId: string): string {
	return `custom:${listId}`;
}

export function backupKeyForList(list: UserList): string | null {
	if (list.id === MY_MOVIES_LIST_ID || list.id === LEGACY_FAVORITES_LIST_ID) {
		return systemBackupKey(MY_MOVIES_LIST_ID);
	}
	if (list.id === WATCH_NEXT_LIST_ID) {
		return systemBackupKey(WATCH_NEXT_LIST_ID);
	}
	if (list.kind === "custom") {
		return customBackupKey(list.id);
	}
	return null;
}

export function customIdFromBackupKey(key: string): string | null {
	if (!key.startsWith("custom:")) return null;
	const id = key.slice("custom:".length);
	if (!id || SYSTEM_LIST_IDS.has(id)) return null;
	return id;
}

export function isSystemListId(id: string): id is SystemListId {
	return id === MY_MOVIES_LIST_ID || id === WATCH_NEXT_LIST_ID;
}
