import type { UserList } from "../types/list";
import {
	LEGACY_FAVORITES_LIST_ID,
	LEGACY_FAVORITES_SEED_NAME,
	MY_MOVIES_LIST_ID,
	MY_MOVIES_SEED_NAME,
	WATCH_NEXT_LIST_ID,
	WATCH_NEXT_SEED_NAME,
} from "../domain/user-document/listConstants";

function isMyMoviesSeedName(name: string): boolean {
	return name === MY_MOVIES_SEED_NAME || name === LEGACY_FAVORITES_SEED_NAME;
}

export function systemListDisplayName(
	list: UserList,
	t: (key: string) => string,
): string {
	if (list.id === MY_MOVIES_LIST_ID || list.id === LEGACY_FAVORITES_LIST_ID) {
		if (isMyMoviesSeedName(list.name)) {
			return t("lists.systemMyMovies");
		}
		return list.name;
	}
	if (list.id === WATCH_NEXT_LIST_ID && list.name === WATCH_NEXT_SEED_NAME) {
		return t("lists.watchNext");
	}
	return list.name;
}