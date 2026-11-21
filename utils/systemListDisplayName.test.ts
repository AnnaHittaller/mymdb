import { describe, expect, it } from "vitest";
import { MY_MOVIES_LIST_ID, WATCH_NEXT_LIST_ID } from "../domain/user-document/listConstants"
import type { UserList } from "../types/list"
import { systemListDisplayName } from "./systemListDisplayName"

function list(partial: Partial<UserList> & Pick<UserList, "id" | "name">): UserList {
	return {
		kind: "system",
		renamable: partial.renamable ?? false,
		createdAt: new Date(0),
		...partial,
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