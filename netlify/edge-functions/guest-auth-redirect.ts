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
	const incoming = new URL(request.url);
	if (!isAuthOnlyPath(incoming.pathname)) {
		return context.next();
	}
	if (hasSessionCookie(request.headers.get("cookie"))) {
		return context.next();
	}
	const login = new URL("/login", request.url);
	login.searchParams.set("redirect", `${incoming.pathname}${incoming.search}`);
	return Response.redirect(login, 302);
}

export const config = {
	path: [...GUEST_AUTH_EDGE_PATHS],
};