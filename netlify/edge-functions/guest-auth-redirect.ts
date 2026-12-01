import {
	GUEST_AUTH_EDGE_PATHS,
	isAuthOnlyPath,
} from "../../utils/authOnlyPaths.ts";

function hasSessionCookie(cookie: string | null): boolean {
	if (!cookie) return false;
	return cookie.split(";").some((part) => {
		const [name, value] = part.trim().split("=");
		return name === "__session" && Boolean(value);
	});
}

export default async function guestAuthRedirect(
	request: Request,
	context: { next: () => Promise<Response> },
) {
	const { pathname } = new URL(request.url);
	if (!isAuthOnlyPath(pathname)) {
		return context.next();
	}
	if (hasSessionCookie(request.headers.get("cookie"))) {
		return context.next();
	}
	return Response.redirect(new URL("/login", request.url), 302);
}

export const config = {
	path: [...GUEST_AUTH_EDGE_PATHS],
};