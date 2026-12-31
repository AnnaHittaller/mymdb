import { describe, expect, it } from "vitest";
import { MY_MOVIES_LIST_ID, WATCH_NEXT_LIST_ID } from "../domain/user-document/listConstants"
import type { UserList } from "../types/list"
import { systemListDisplayName, systemListIsDefaultSeedName } from "./systemListDisplayName"

function list(partial: { id: string; name: string; renamable?: boolean }): UserList {
	return {
		id: partial.id,
		name: partial.name,
		kind: "system",
		renamable: partial.renamable ?? false,
		createdAt: new Date(0),
	}
}

const t = (key: string) => key

describe("systemListDisplayName", () => {
	it("localizes my movies", () => {
		expect(
			systemListDisplayName(list({ id: MY_MOVIES_LIST_ID, name: "My movies" }), t),
		).toBe("lists.systemMyMovies")
	})

	it("localizes watch next seed name", () => {
		expect(
			systemListDisplayName(list({ id: WATCH_NEXT_LIST_ID, name: "Watch next", renamable: false }), t),
		).toBe("lists.watchNext")
	})

	it("uses stored name when watch next was renamed", () => {
		expect(
			systemListDisplayName(list({ id: WATCH_NEXT_LIST_ID, name: "My queue", renamable: false }), t),
		).toBe("My queue")
	})
})

describe("systemListIsDefaultSeedName", () => {
	it("is true for my movies seed", () => {
		expect(systemListIsDefaultSeedName(list({ id: MY_MOVIES_LIST_ID, name: "My movies" }))).toBe(true)
	})

	it("is false after my movies was renamed", () => {
		expect(systemListIsDefaultSeedName(list({ id: MY_MOVIES_LIST_ID, name: "Filmjeim" }))).toBe(false)
	})
})