/**
 * Dark-only shell: Nuxt UI tokens follow `html.dark`. A stored `system` or `light`
 * preference (or OS light mode with `system`) yields light UI variables on our dark
 * static palette — especially visible on mobile and in PWA standalone.
 */
export default defineNuxtPlugin(() => {
	const colorMode = useColorMode();
	if (colorMode.preference !== 'dark') {
		colorMode.preference = 'dark';
	}
});