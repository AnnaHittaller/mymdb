import { ListCapError, ListCountCapError } from "../../domain/user-document/listConstants";
import { CollabAccessError, NotConvertibleListError } from "../../domain/collab/errors";

const ACCESS_STATUS: Record<CollabAccessError["code"], number> = {
	not_found: 404,
	not_member: 404,
	not_owner: 403,
	owner_cannot_leave: 403,
	not_an_editor: 400,
	member_cap: 409,
	invalid_invite: 400,
	invalid_name: 400,
	invalid_item: 400,
};

export function rethrowCollabError(error: unknown): never {
	if (error instanceof CollabAccessError) {
		throw createError({
			statusCode: ACCESS_STATUS[error.code],
			message: error.message,
			data: { code: error.code },
		});
	}
	if (error instanceof NotConvertibleListError) {
		throw createError({
			statusCode: error.code === "missing" ? 404 : 400,
			message: error.message,
			data: { code: error.code },
		});
	}
	if (error instanceof ListCapError) {
		throw createError({
			statusCode: 400,
			message: error.message,
			data: { code: "title_cap", listId: error.listId },
		});
	}
	if (error instanceof ListCountCapError) {
		throw createError({
			statusCode: 400,
			message: error.message,
			data: { code: "list_cap" },
		});
	}
	throw error;
}
