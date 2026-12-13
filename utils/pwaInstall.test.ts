import { describe, expect, it } from "vitest";
import { isIosLikeDevice, pwaInstallSurface } from "./pwaInstall";

describe("pwaInstallSurface", () => {
	it("hides the control in an installed standalone window", () => {
		expect(pwaInstallSurface({
			standalone: true,
			canPrompt: true,
			ios: false,
			bipTimedOut: true,
		})).toBe("hidden");
	});

	it("shows the native prompt button when Chrome has given beforeinstallprompt", () => {
		expect(pwaInstallSurface({
			standalone: false,
			canPrompt: true,
			ios: false,
			bipTimedOut: false,
		})).toBe("prompt");
	});

	it("shows a how-to on iOS and after Chrome never fires a prompt", () => {
		expect(pwaInstallSurface({
			standalone: false,
			canPrompt: false,
			ios: true,
			bipTimedOut: false,
		})).toBe("guide");
		expect(pwaInstallSurface({
			standalone: false,
			canPrompt: false,
			ios: false,
			bipTimedOut: true,
		})).toBe("guide");
	});
});

describe("isIosLikeDevice", () => {
	it("treats iPhone and iPadOS desktop-UA tablets as iOS", () => {
		expect(isIosLikeDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", "iPhone", 5)).toBe(true);
		expect(isIosLikeDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", "MacIntel", 5)).toBe(true);
		expect(isIosLikeDevice("Mozilla/5.0 (Linux; Android 14)", "Linux armv8l", 5)).toBe(false);
	});
});
