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

export function formatCalendarDate(value: string, month: "long" | "short"): string | null {
	return Option.match(DateTime.make(value), {
		onNone: () => null,
		onSome: (date) => DateTime.formatIsoDateUtc(date) === value
			? DateTime.formatIntl(date, new Intl.DateTimeFormat(uiLanguage(), {
					day: "numeric",
					month,
					timeZone: "UTC",
					...(month === "long" ? { year: "numeric" } : {}),
				}))
			: null,
	});
}

export function formatReleaseDate(value: string | null): string | null {
	if (!value) return null;
	if (/^\d{4}(?:-(?:0[1-9]|1[0-2]))?$/u.test(value)) return value.slice(0, 4);
	return formatCalendarDate(value, "long");
}
