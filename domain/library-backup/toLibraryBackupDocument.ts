import type { AppLocale } from "../locale/appLocale";
import type { CatalogPrefs } from "../user-document/catalogPrefs";
import type { TriggerWarningPrefs } from "../user-document/triggerWarningPrefs";
import { SCHEMA_VERSION_V2 } from "../user-document/listConstants";
import type { UserDocumentData } from "../user-document/types";
import type { UserList } from "../../types/list";
import type { UserMovie } from "../../types/movie";

export function toLibraryBackupDocument(source: {
	lists: UserList[];
	movies: UserMovie[];
	seenKeys?: readonly string[];
	theme: string;
	locale?: AppLocale;
	catalogPrefs: CatalogPrefs;
	triggerWarningPrefs?: TriggerWarningPrefs;
}): UserDocumentData {
	return {
		schemaVersion: SCHEMA_VERSION_V2,
		uid: "",
		username: "",
		email: "",
		theme: source.theme,
		locale: source.locale,
		catalogPrefs: source.catalogPrefs,
		lists: source.lists,
		movies: source.movies,
		seenKeys: source.seenKeys ? [...source.seenKeys] : [],
		...(source.triggerWarningPrefs ? { triggerWarningPrefs: source.triggerWarningPrefs } : {}),
	};
}
