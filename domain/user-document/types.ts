import type { UserList } from "../../types/list";
import type { UserMovie } from "../../types/movie";
import type { CatalogPrefs } from "./catalogPrefs";
import type { TriggerWarningPrefs } from "./triggerWarningPrefs";

export type UserDocumentData = {
	schemaVersion?: number;
	uid: string;
	username: string;
	email: string;
	theme: string;
	locale?: string;
	/**
	 * Absent: never asked (do not send, may prompt).
	 * false: declined. true: send collaborative-list pushes.
	 */
	collabPushEnabled?: boolean;
	catalogPrefs: CatalogPrefs;
	triggerWarningPrefs?: TriggerWarningPrefs;
	lists: UserList[];
	/** User-defined list order (list ids). When absent, default order applies until first save. */
	listOrder?: string[];
	movies: UserMovie[];
	/** Catalog keys (`movie:550`, `tv:1396`) marked seen. Not a list membership. */
	seenKeys?: string[];
};

export type UserDocumentStore = {
	current: () => UserDocumentData | null;
	subscribe: (listener: (document: UserDocumentData | null) => void) => () => void;
	transact: (update: (document: UserDocumentData | null) => UserDocumentData) => Promise<void>;
};
