import * as Data from "effect/Data";
import * as Effect from "effect/Effect";
import * as Stream from "effect/Stream";
import * as Queue from "effect/Queue";
import { browser as nativeBrowser } from "wxt/browser";

// The platform namespace belongs at this SDK boundary, preserving native Firefox promises.
export const browser = import.meta.env.FIREFOX ? nativeBrowser : chrome;

class BrowserSdkError extends Data.TaggedError("BrowserSdkError")<{
	readonly operation: string;
	readonly cause: unknown;
}> {
	override get message() {
		return "Browser SDK failed.";
	}
}

/** Exact WebExtension Promise operations. Business state and retries live in native services. */
export const browserOperation = <A>(operation: string, run: () => Promise<A>) =>
	Effect.tryPromise({
		try: run,
		catch: (cause) => new BrowserSdkError({ operation, cause }),
	});
export const sendRuntimeMessage = (message: unknown) =>
	browserOperation("runtime.sendMessage", () =>
		browser.runtime.sendMessage<unknown>(message),
	);
export const getStored = (
	area: "local" | "session",
	key: string,
): Effect.Effect<Record<string, unknown>, BrowserSdkError> =>
	browserOperation(`storage.${area}.get`, () =>
		import.meta.env.FIREFOX
			? nativeBrowser.storage[area].get(key)
			: chrome.storage[area].get(key),
	);
export const sendTabMessage = (tabId: number, message: unknown) =>
	browserOperation("tabs.sendMessage", () =>
		import.meta.env.FIREFOX
			? nativeBrowser.tabs.sendMessage(tabId, message)
			: chrome.tabs.sendMessage(tabId, message),
	);
export const setStored = (
	area: "local" | "session",
	values: Record<string, unknown>,
) =>
	browserOperation(`storage.${area}.set`, () =>
		browser.storage[area].set(values),
	);
export const removeStored = (key: string) =>
	browserOperation("storage.local.remove", () =>
		browser.storage.local.remove(key),
	);
export const readBrowserCommands = () =>
	browserOperation("commands.getAll", () => browser.commands.getAll());
export const readActiveTabs = () =>
	browserOperation("tabs.query", () =>
		browser.tabs.query({ active: true, currentWindow: true }),
	);
export const writeClipboard = (text: string) =>
	browserOperation("clipboard.writeText", () =>
		navigator.clipboard.writeText(text),
	);
const origins = ["https://open.spotify.com/*", "https://dynamoi.com/*"];
export const containsSiteAccess = () =>
	browserOperation("permissions.contains", () =>
		browser.permissions.contains({ origins }),
	);
export const requestSiteAccess = () =>
	browserOperation("permissions.request", () =>
		browser.permissions.request({ origins }),
	);
export const siteAccessChanges = Stream.callback<void>((queue) =>
	Effect.acquireRelease(
		Effect.sync(() => {
			const changed = () => {
				Queue.offerUnsafe(queue, undefined);
			};
			browser.permissions.onAdded.addListener(changed);
			browser.permissions.onRemoved.addListener(changed);
			return changed;
		}),
		(changed) =>
			Effect.sync(() => {
				browser.permissions.onAdded.removeListener(changed);
				browser.permissions.onRemoved.removeListener(changed);
			}),
	),
);
