/**
 * VueFire's /api/__session handler lets verifyIdToken throw, which becomes a 500
 * and was crashing app startup. A bad or expired token is an auth failure.
 */
export default defineNitroPlugin((nitroApp) => {
	nitroApp.hooks.hook("error", (error, { event }) => {
		if (!event) return;
		const path = event.path?.split("?")[0];
		if (path !== "/api/__session") return;
		error.statusCode = 401;
		error.statusMessage = "Unauthorized";
		error.message = "Unauthorized";
	});
});