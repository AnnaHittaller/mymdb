import type { AppLocale } from "~/domain/locale/appLocale"
import { normalizeAppLocale } from "~/domain/locale/appLocale"

type UserDocumentApi = ReturnType<typeof useUserDocument>

export function useLocaleProfileSync(document: UserDocumentApi) {
	const user = useCurrentUser()
	const { locale, setLocale } = useI18n()
	const catalogStamp = ref(0)
	const applyProfileLocale = ref(false)

	onMounted(() => {
		applyProfileLocale.value = true
	})

	async function refreshCatalogForLocale() {
		if (import.meta.client) {
			await refreshNuxtData()
		}
		if (user.value) {
			await document.refreshLibraryCatalog()
		}
		catalogStamp.value += 1
	}

	function syncFromDocument() {
		if (!applyProfileLocale.value || !user.value) return
		const stored = normalizeAppLocale(document.locale.value)
		if (stored === normalizeAppLocale(locale.value)) return
		void setLocale(stored).then(() => refreshCatalogForLocale())
	}

	watch(
		() => [applyProfileLocale.value, user.value?.uid, document.locale.value] as const,
		() => {
			syncFromDocument()
		},
	)

	async function changeLocale(next: AppLocale) {
		const normalized = normalizeAppLocale(next)
		if (normalizeAppLocale(locale.value) !== normalized) {
			await setLocale(normalized)
		}
		if (user.value) {
			await document.setLocale(normalized)
		}
		await refreshCatalogForLocale()
	}

	return { changeLocale, catalogStamp }
}