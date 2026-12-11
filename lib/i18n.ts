import { DateTime, Option } from "effect";
import type messages from "../public/_locales/en/messages.json";
import { browser } from "./browser-sdk.adapter";
/** Localized UI string from public/_locales; English is the default locale. */
export function t(
	key: keyof typeof messages,
	substitutions?: string | string[],
): string {
	return browser.i18n.getMessage(key, substitutions) || key;
}

/** Language of the catalog Chrome actually loaded (English when the UI language has none). */
export function uiLanguage(): string {
	return t("uiLanguage");
}

export function formatReleaseDate(value: string | null): string | null {
	if (!value) return null;
	const [year, month, day] = value.split("-").map(Number);
	if (!year) return value;
	if (!(month && day)) return String(year);
	const date = Option.getOrThrowWith(
		DateTime.make({
			year: year > 0 && year < 100 ? year + 1900 : year,
			month,
			day,
		}),
		() => new RangeError("Invalid time value"),
	);
	return DateTime.formatIntl(
		date,
		new Intl.DateTimeFormat(uiLanguage(), {
			day: "numeric",
			month: "long",
			timeZone: "UTC",
			year: "numeric",
		}),
	);
}
