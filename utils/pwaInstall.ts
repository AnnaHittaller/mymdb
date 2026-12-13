export type PwaInstallSurface = "hidden" | "prompt" | "guide";

export function isIosLikeDevice(userAgent: string, platform: string, maxTouchPoints: number): boolean {
	if (/iPad|iPhone|iPod/.test(userAgent)) return true;
	return platform === "MacIntel" && maxTouchPoints > 1;
}

export function pwaInstallSurface(input: {
	standalone: boolean;
	canPrompt: boolean;
	ios: boolean;
	bipTimedOut: boolean;
}): PwaInstallSurface {
	if (input.standalone) return "hidden";
	if (input.canPrompt) return "prompt";
	if (input.ios || input.bipTimedOut) return "guide";
	return "hidden";
}
