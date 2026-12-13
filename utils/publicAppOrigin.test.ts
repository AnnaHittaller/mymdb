import { describe, expect, it } from "vitest";
import { CANONICAL_PRODUCTION_ORIGIN, publicAppOriginForRequest } from "./publicAppOrigin";

describe("publicAppOriginForRequest", () => {
	it("keeps mymdb and Netlify hosts so preview deploys still share their own origin", () => {
		expect(publicAppOriginForRequest("https://mymdb.eu")).toBe("https://mymdb.eu");
		expect(publicAppOriginForRequest("https://www.mymdb.eu/")).toBe("https://www.mymdb.eu");
		expect(publicAppOriginForRequest("https://deploy--mymdb.netlify.app")).toBe(
			"https://deploy--mymdb.netlify.app",
		);
	});

	it("rewrites Firebase Hosting aliases so invite and push links open the installed PWA", () => {
		expect(publicAppOriginForRequest("https://mymdb.firebaseapp.com")).toBe(CANONICAL_PRODUCTION_ORIGIN);
		expect(publicAppOriginForRequest("https://mymdb.web.app/lists/join/x")).toBe(
			CANONICAL_PRODUCTION_ORIGIN,
		);
		expect(publicAppOriginForRequest("https://old.firebaseapp.com", "https://mymdb.eu")).toBe(
			"https://mymdb.eu",
		);
		expect(publicAppOriginForRequest("https://old.web.app", "https://preview.netlify.app")).toBe(
			"https://preview.netlify.app",
		);
	});
});
