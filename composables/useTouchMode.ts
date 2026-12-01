const touchModeQuery = "(pointer: coarse)";

export function useTouchMode() {
	const isTouchMode = ref(
		import.meta.client ? window.matchMedia(touchModeQuery).matches : false,
	);

	onMounted(() => {
		const media = window.matchMedia(touchModeQuery);
		const sync = () => {
			isTouchMode.value = media.matches;
		};
		sync();
		media.addEventListener("change", sync);
		onUnmounted(() => media.removeEventListener("change", sync));
	});

	return { isTouchMode: readonly(isTouchMode) };
}