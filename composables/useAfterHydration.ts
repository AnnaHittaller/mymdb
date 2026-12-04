/**
 * False on the server and during the hydration render, true after mount.
 * Auth-dependent markup must use this so the signed-in session cannot disagree
 * with the HTML the browser hydrates.
 */
export function useAfterHydration() {
	const ready = ref(false);
	onMounted(() => {
		ready.value = true;
	});
	return ready;
}
