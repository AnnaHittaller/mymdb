import { describe, expect, it } from "vitest";
import { collabPushNotice } from "./collabPushPayload";

describe("collabPushNotice", () => {
	it("reads the data-only multicast shape", () => {
		expect(collabPushNotice({
			data: {
				title: "«Horror»",
				body: "Anna added Alien",
				sharedListId: "list-1",
				path: "/lists/c/list-1",
			},
		})).toEqual({
			title: "«Horror»",
			body: "Anna added Alien",
			listId: "list-1",
			path: "/lists/c/list-1",
		});
	});

	it("reads webpush.notification plus nested FCM_MSG", () => {
		expect(collabPushNotice({
			FCM_MSG: {
				notification: { title: "«Horror»", body: "Anna added Alien" },
				data: { sharedListId: "list-1", path: "/lists/c/list-1" },
			},
		})).toEqual({
			title: "«Horror»",
			body: "Anna added Alien",
			listId: "list-1",
			path: "/lists/c/list-1",
		});
	});
});
