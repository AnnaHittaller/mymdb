import type { MediaType } from "../../types/catalog";
import type {
	LibraryBackupEntry,
	LibraryBackupFile,
	LibraryBackupListRef,
} from "../../types/libraryBackup";
import {
	LIBRARY_BACKUP_APP,
	LIBRARY_BACKUP_MAX_FILE_BYTES,
	LIBRARY_BACKUP_SCHEMA_VERSION,
} from "../../types/libraryBackup";
import { parseCatalogEntry } from "../../utils/catalogKey";
import { MAX_CUSTOM_LISTS, MAX_LIST_NAME_LENGTH, MAX_LIST_TITLES } from "../user-document/listConstants";
import { normalizeSeenKeys } from "../user-document/seenKeys";
import { customIdFromBackupKey, isSystemListId, sharedBackupKey, systemBackupKey } from "./listKeys";

export type LibraryBackupParseErrorCode =
	| "invalid_json"
	| "invalid_shape"
	| "unsupported_version"
	| "wrong_app"
	| "too_many_titles"
	| "too_many_lists"
	| "file_too_large";

export type LibraryBackupParseResult =
	| { ok: true; file: LibraryBackupFile }
	| { ok: false; code: LibraryBackupParseErrorCode };

const EPOCH_ISO = new Date(0).toISOString();

function isRecord(value: unknown): value is Record<string, unknown> {
	return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function byteLength(text: string): number {
	return new TextEncoder().encode(text).length;
}

function joinedAtIso(value: unknown): string | null {
	if (value === undefined) return EPOCH_ISO;
	if (typeof value !== "string") return null;
	const parsed = new Date(value);
	if (Number.isNaN(parsed.getTime())) return null;
	return parsed.toISOString();
}

function parseList(value: unknown, seenKeys: Set<string>): LibraryBackupListRef | null {
	if (!isRecord(value)) return null;
	if (typeof value.key !== "string" || typeof value.name !== "string") return null;
	if (value.name.trim().length > MAX_LIST_NAME_LENGTH) return null;
	if (seenKeys.has(value.key)) return null;
	if (value.kind === "system") {
		if (typeof value.systemListId !== "string" || !isSystemListId(value.systemListId)) return null;
		if (value.key !== systemBackupKey(value.systemListId)) return null;
		return {
			key: value.key,
			kind: "system",
			systemListId: value.systemListId,
			name: value.name,
		};
	}
	if (value.kind === "collaborative") {
		if (typeof value.sharedListId !== "string") return null;
		const sharedListId = value.sharedListId.trim();
		if (!sharedListId) return null;
		if (value.key !== sharedBackupKey(sharedListId)) return null;
		if (value.role !== "owner" && value.role !== "editor") return null;
		return {
			key: value.key,
			kind: "collaborative",
			name: value.name,
			sharedListId,
			role: value.role,
		};
	}
	if (value.kind !== "custom") return null;
	if (customIdFromBackupKey(value.key) === null) return null;
	return {
		key: value.key,
		kind: "custom",
		name: value.name,
	};
}

function parseEntry(value: unknown, listKeys: Set<string>): LibraryBackupEntry | null {
	if (!isRecord(value)) return null;
	if (typeof value.id !== "string" || !/^\d+$/.test(value.id)) return null;
	if (value.mediaType !== "movie" && value.mediaType !== "tv") return null;
	if (typeof value.title !== "string") return null;
	if (!(value.rating === null || typeof value.rating === "number")) return null;
	if (!(value.poster === null || value.poster === undefined || typeof value.poster === "string")) {
		return null;
	}
	if (!parseCatalogEntry(`${value.mediaType}:${value.id}`)) return null;
	if (!Array.isArray(value.memberships) || value.memberships.length === 0) return null;
	const memberships: LibraryBackupEntry["memberships"] = [];
	const used = new Set<string>();
	for (const membership of value.memberships) {
		if (!isRecord(membership) || typeof membership.listKey !== "string") return null;
		if (!listKeys.has(membership.listKey) || used.has(membership.listKey)) return null;
		const joinedAt = joinedAtIso(membership.joinedAt);
		if (!joinedAt) return null;
		used.add(membership.listKey);
		memberships.push({ listKey: membership.listKey, joinedAt });
	}
	return {
		id: value.id,
		mediaType: value.mediaType as MediaType,
		title: value.title,
		poster: typeof value.poster === "string" ? value.poster : null,
		rating: typeof value.rating === "number" ? value.rating : null,
		memberships,
	};
}

export function parseLibraryBackup(text: string): LibraryBackupParseResult {
	if (byteLength(text) > LIBRARY_BACKUP_MAX_FILE_BYTES) {
		return { ok: false, code: "file_too_large" };
	}
	let raw: unknown;
	try {
		raw = JSON.parse(text);
	} catch {
		return { ok: false, code: "invalid_json" };
	}
	if (!isRecord(raw)) return { ok: false, code: "invalid_shape" };
	if (typeof raw.schemaVersion === "number" && raw.schemaVersion !== LIBRARY_BACKUP_SCHEMA_VERSION) {
		return { ok: false, code: "unsupported_version" };
	}
	if (raw.schemaVersion !== LIBRARY_BACKUP_SCHEMA_VERSION) {
		return { ok: false, code: "invalid_shape" };
	}
	if (raw.app !== LIBRARY_BACKUP_APP) {
		return raw.app === undefined ? { ok: false, code: "invalid_shape" } : { ok: false, code: "wrong_app" };
	}
	if (typeof raw.exportedAt !== "string" || Number.isNaN(new Date(raw.exportedAt).getTime())) {
		return { ok: false, code: "invalid_shape" };
	}
	if (!Array.isArray(raw.lists) || !Array.isArray(raw.entries)) {
		return { ok: false, code: "invalid_shape" };
	}

	const lists: LibraryBackupListRef[] = [];
	const listKeys = new Set<string>();
	let customLists = 0;
	for (const item of raw.lists) {
		const list = parseList(item, listKeys);
		if (!list) return { ok: false, code: "invalid_shape" };
		if (list.kind === "custom" || list.kind === "collaborative") customLists += 1;
		listKeys.add(list.key);
		lists.push(list);
	}
	if (customLists > MAX_CUSTOM_LISTS) {
		return { ok: false, code: "too_many_lists" };
	}

	const entries: LibraryBackupEntry[] = [];
	const catalogKeys = new Set<string>();
	const titlesPerList = new Map<string, number>();
	for (const item of raw.entries) {
		const entry = parseEntry(item, listKeys);
		if (!entry) return { ok: false, code: "invalid_shape" };
		const catalog = `${entry.mediaType}:${entry.id}`;
		if (catalogKeys.has(catalog)) return { ok: false, code: "invalid_shape" };
		catalogKeys.add(catalog);
		for (const membership of entry.memberships) {
			const count = (titlesPerList.get(membership.listKey) ?? 0) + 1;
			if (count > MAX_LIST_TITLES) return { ok: false, code: "too_many_titles" };
			titlesPerList.set(membership.listKey, count);
		}
		entries.push(entry);
	}

	const file: LibraryBackupFile = {
		schemaVersion: LIBRARY_BACKUP_SCHEMA_VERSION,
		app: LIBRARY_BACKUP_APP,
		exportedAt: new Date(raw.exportedAt).toISOString(),
		lists,
		entries,
	};
	if (raw.seenKeys !== undefined) {
		if (!Array.isArray(raw.seenKeys)) return { ok: false, code: "invalid_shape" };
		file.seenKeys = normalizeSeenKeys(raw.seenKeys);
	}
	return { ok: true, file };
}
