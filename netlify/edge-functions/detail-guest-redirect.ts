function hasSessionCookie(cookie: string | null): boolean {
	if (!cookie) return false;
	return cookie.split(";").some((part) => {
		const [name, value] = part.trim().split("=");
		return name === "__session" && Boolean(value);
	});
}

export default async function detailGuestRedirect(
	request: Request,
	context: { next: () => Promise<Response> },
) {
	if (!hasSessionCookie(request.headers.get("cookie"))) {
		return Response.redirect(new URL("/login", request.url), 302);
	}
	return context.next();
}

export const config = {
	path: ["/movie/*", "/show/*"],
};
