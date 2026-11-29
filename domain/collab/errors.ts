export type CollabAccessCode =
	| "not_found"
	| "not_member"
	| "not_owner"
	| "owner_cannot_leave"
	| "not_an_editor"
	| "member_cap"
	| "invalid_invite"
	| "invalid_name"
	| "invalid_item";

export class CollabAccessError extends Error {
	readonly code: CollabAccessCode;

	constructor(code: CollabAccessCode, message: string) {
		super(message);
		this.name = "CollabAccessError";
		this.code = code;
	}
}

export class NotConvertibleListError extends Error {
	readonly code: "missing" | "not_custom";

	constructor(code: "missing" | "not_custom") {
		super(
			code === "missing"
				? "List not found."
				: "Only a private custom list can become collaborative.",
		);
		this.name = "NotConvertibleListError";
		this.code = code;
	}
}
