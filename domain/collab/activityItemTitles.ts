import type { MediaType } from "../../types/catalog";
import type { SharedListActivityEvent, SharedListItem } from "../../types/collab";
import { catalogKey, defaultMediaType } from "../../utils/catalogKey";

type ItemActivityEvent = Extract<SharedListActivityEvent, { type: "item_added" | "item_removed" }>;

export function mediaTypeForActivityItem(
	event: ItemActivityEvent,
	items: readonly Pick<SharedListItem, "id" | "mediaType">[],
): MediaType | undefined {
	if (event.itemMediaType === "movie" || event.itemMediaType === "tv") {
		return event.itemMediaType;
	}
	const onList = items.filter((item) => item.id === event.itemId);
	if (onList.length === 1) return defaultMediaType(onList[0]!.mediaType);
	return undefined;
}

/** Catalog keys to pass to `/api/catalog/summaries` for activity item events. */
export function catalogKeysForActivityLocalization(
	events: readonly SharedListActivityEvent[],
	items: readonly Pick<SharedListItem, "id" | "mediaType">[],
): string[] {
	const keys = new Set<string>();
	for (const event of events) {
		if (event.type !== "item_added" && event.type !== "item_removed") continue;
		if (event.itemMediaType === "movie" || event.itemMediaType === "tv") {
			keys.add(catalogKey(event.itemId, event.itemMediaType));
			continue;
		}
		const onList = items.filter((item) => item.id === event.itemId);
		if (onList.length === 1) {
			keys.add(catalogKey(onList[0]!.id, onList[0]!.mediaType));
			continue;
		}
		if (onList.length > 1) {
			for (const item of onList) keys.add(catalogKey(item.id, item.mediaType));
			continue;
		}
		keys.add(catalogKey(event.itemId, "movie"));
		keys.add(catalogKey(event.itemId, "tv"));
	}
	return [...keys];
}

export function activityItemTitle(
	event: ItemActivityEvent,
	items: readonly Pick<SharedListItem, "id" | "mediaType">[],
	localizedByKey: Readonly<Record<string, string>>,
): string {
	const mediaType = mediaTypeForActivityItem(event, items);
	if (mediaType) {
		const localized = localizedByKey[catalogKey(event.itemId, mediaType)];
		if (localized) return localized;
	}
	const movieTitle = localizedByKey[catalogKey(event.itemId, "movie")];
	if (movieTitle) return movieTitle;
	const tvTitle = localizedByKey[catalogKey(event.itemId, "tv")];
	if (tvTitle) return tvTitle;
	return event.itemTitle;
}