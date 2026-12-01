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
	catalogPrefs: CatalogPrefs;
	triggerWarningPrefs?: TriggerWarningPrefs;
	lists: UserList[];
	movies: UserMovie[];
	/** Catalog keys (`movie:550`, `tv:1396`) marked seen. Not a list membership. */
	seenKeys?: string[];
};

export type UserDocumentStore = {
	current: () => UserDocumentData | null;
	subscribe: (listener: (document: UserDocumentData | null) => void) => () => void;
	transact: (update: (document: UserDocumentData | null) => UserDocumentData) => Promise<void>;
};
