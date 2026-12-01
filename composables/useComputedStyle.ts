import { computed } from "vue";
import { useCurrentUser } from "vuefire";
import { resolveThemeAccent } from "~/constants/themeAccentColors";

const DEFAULT_THEME = "emerald";

export const useComputedStyle = (userDocument = useUserDocument()) => {
	const { theme } = userDocument;
	const user = useCurrentUser();
	const config = useAppConfig();

	const effectiveTheme = computed(() => {
		if (!user.value) {
			return DEFAULT_THEME;
		}
		return resolveThemeAccent(theme.value, DEFAULT_THEME);
	});

	watchEffect(() => {
		config.ui.colors.primary = effectiveTheme.value;
	});

	return { effectiveTheme };
};
