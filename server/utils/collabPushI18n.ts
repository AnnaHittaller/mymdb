import { normalizeAppLocale, type AppLocale } from "../../domain/locale/appLocale";
import de from "../../i18n/locales/de.json";
import en from "../../i18n/locales/en.json";
import hu from "../../i18n/locales/hu.json";

const TABLES: Record<AppLocale, typeof en> = { en, de, hu };

function readKey(table: typeof en, key: string): string | undefined {
	let current: unknown = table;
	for (const part of key.split(".")) {
		if (!current || typeof current !== "object" || Array.isArray(current)) return undefined;
		current = (current as Record<string, unknown>)[part];
	}
	return typeof current === "string" ? current : undefined;
}

export function collabPushTranslate(locale: unknown) {
	const code = normalizeAppLocale(locale);
	const table = TABLES[code];
	return (key: string, params?: Record<string, string>) => {
		const template = readKey(table, key) ?? readKey(en, key) ?? key;
		if (!params) return template;
		let text = template;
		for (const [name, value] of Object.entries(params)) {
			text = text.replaceAll(`{${name}}`, value);
		}
		return text;
	};
}
