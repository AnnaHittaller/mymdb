import { describe, expect, it } from "vitest";
import { isKnownAppPath } from "./knownAppPath";

describe("isKnownAppPath", () => {
	it("accepts real app routes", () => {
		for (const path of [
			"/",
			"/login",
			"/movie/550",
			"/show/1399",
			"/lists/my-list",
			"/lists/c/abc",
			"/lists/join/token",
			"/s/share-id",
			"/profile/settings",
			"/profile/push-debug",
			"/api/catalog/trending",
			"/_nuxt/entry.js",
			"/_i18n/a3f8ac63/en/messages.json",
			"/robots.txt",
			"/notification-badge-96.png",
			"/pwa-192x192.png",
		]) {
			expect(isKnownAppPath(path), path).toBe(true);
		}
	});

	it("rejects scanner junk", () => {
		for (const path of [
			"/8488_machacar-aceitunas-máquina.html",
			"/30236_mandíbula-en-trituradoras.html",
			"/.env",
			"/wp-login.php",
			"/xmlrpc.php",
			"/totally/unknown/deep/path",
			"/api/v1/users",
			"/api/admin/config",
		]) {
			expect(isKnownAppPath(path), path).toBe(false);
		}
	});
});