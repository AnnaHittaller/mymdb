import { describe, expect, it } from "vitest";
import type { SharedListActivityEvent, SharedListItem } from "../../types/collab";
import {
	activityItemTitle,
	catalogKeysForActivityLocalization,
	mediaTypeForActivityItem,
} from "./activityItemTitles";

const item: SharedListItem = {
	id: "103",
	mediaType: "movie",
	title: "Stored HU",
	poster: null,
	rating: 8,
	addedAt: "2026-01-01T00:00:00.000Z",
	addedByUid: "u1",
};

function itemEvent(type: "item_added" | "item_removed", patch: Partial<SharedListActivityEvent> = {}): SharedListActivityEvent {
	return {
		type,
		at: "2026-01-02T00:00:00.000Z",
		actorUid: "u1",
		actorDisplayName: "Anna",
		itemId: "103",
		itemTitle: "Stored HU",
		...patch,
	} as SharedListActivityEvent;
}

describe("activityItemTitles", () => {
	it("prefers itemMediaType on the event for removed titles", () => {
		const event = itemEvent("item_removed", { itemMediaType: "movie" });
		expect(mediaTypeForActivityItem(event, [])).toBe("movie");
		expect(catalogKeysForActivityLocalization([event], [])).toEqual(["movie:103"]);
	});

	it("falls back to movie and tv keys when the title was removed and type is unknown", () => {
		const event = itemEvent("item_removed");
		expect(catalogKeysForActivityLocalization([event], [])).toEqual(["movie:103", "tv:103"]);
	});

	it("uses localized title when available", () => {
		const event = itemEvent("item_added", { itemMediaType: "movie" });
		expect(
			activityItemTitle(event, [item], { "movie:103": "Mulholland Drive" }),
		).toBe("Mulholland Drive");
	});

	it("keeps stored title when localization is missing", () => {
		const event = itemEvent("item_added");
		expect(activityItemTitle(event, [item], {})).toBe("Stored HU");
	});
});