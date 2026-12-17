import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as ManagedRuntime from "effect/ManagedRuntime";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { browser, browserOperation } from "./browser-sdk.adapter";
import { BackgroundLookup } from "./background-service";
import { t } from "./i18n";
import { ToBackgroundSchema, type ToContent } from "./messages";
import { HistoryStore } from "./storage";

const UNINSTALL_URL =
	"https://dynamoi.com/support?utm_source=chrome-extension&utm_medium=extension&utm_campaign=uninstall";
const BADGE_COLOR = "#e2733f",
	BADGE_TEXT_COLOR = "#0c0b0a";

/** MV3 callback/Promise host boundary; native services own all business work. */
export function startBackground() {
	const runtime = ManagedRuntime.make(BackgroundLookup.layer);
	void browser.runtime.setUninstallURL(UNINSTALL_URL);
	browser.runtime.onInstalled.addListener(({ reason }) => {
		if (reason === "install")
			void browser.tabs.create({
				url: browser.runtime.getURL("/welcome.html"),
			});
	});
	browser.runtime.onMessage.addListener(
		(raw: unknown, sender, sendResponse) => {
			const parsed = Schema.decodeUnknownOption(ToBackgroundSchema)(raw);
			if (Option.isNone(parsed)) return false;
			const message = parsed.value;
			if (message.type === "PAGE") {
				const tabId = sender.tab?.id;
				if (tabId !== undefined) {
					const text = message.itemType
						? t(message.itemType === "album" ? "fieldUpc" : "fieldIsrc")
						: "";
					void browser.action.setBadgeText({ tabId, text });
					void browser.action.setBadgeBackgroundColor({
						color: BADGE_COLOR,
						tabId,
					});
					void browser.action.setBadgeTextColor({
						color: BADGE_TEXT_COLOR,
						tabId,
					});
					void browser.action.setTitle({
						tabId,
						title: message.itemType ? t("badgeDetected") : t("extName"),
					});
				}
				return false;
			}
			const work = Effect.gen(function* () {
				switch (message.type) {
					case "LOOKUP":
						return yield* (yield* BackgroundLookup).lookup(message.target);
					case "ARTIST":
						return yield* (yield* BackgroundLookup).artist(message.artistKey);
					case "HISTORY_READ":
						return yield* (yield* HistoryStore).readHistory;
					case "HISTORY_CLEAR":
						yield* (yield* HistoryStore).clearHistory;
						return true;
					case "RATING_READ":
						return yield* (yield* HistoryStore).readRating;
					case "RATING_FINISH":
						yield* (yield* HistoryStore).finishRating;
						return true;
				}
			});
			runtime.runCallback(work, {
				// Keep the response asynchronous even on a synchronous cache hit.
				onExit: (exit) =>
					queueMicrotask(() => {
						if (Exit.isSuccess(exit)) sendResponse(exit.value);
						else if (message.type === "ARTIST")
							sendResponse({ status: "none" });
						else if (message.type === "LOOKUP")
							sendResponse({ status: "unavailable" });
						else sendResponse(null);
					}),
			});
			return true;
		},
	);
	browser.commands.onCommand.addListener((command, tab) => {
		if (command !== "toggle-card" || tab?.id === undefined) return;
		const message: ToContent = { type: "TOGGLE_CARD" };
		// Unsupported pages have no content-script listener.
		const tabId = tab.id;
		Effect.runCallback(
			browserOperation("tabs.sendMessage", () =>
				browser.tabs.sendMessage(tabId, message),
			).pipe(Effect.ignore),
		);
	});
}
