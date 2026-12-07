import * as Data from "effect/Data";
import * as Effect from "effect/Effect";
import * as Stream from "effect/Stream";
import * as Queue from "effect/Queue";
import { browser as nativeBrowser } from "wxt/browser";

// The platform namespace belongs at this SDK boundary, preserving native Firefox promises.
export const browser = import.meta.env.FIREFOX ? nativeBrowser : chrome;

export class BrowserSdkError extends Data.TaggedError("BrowserSdkError")<{
	readonly operation: string;
	readonly cause: unknown;
}> {}

/** Exact WebExtension Promise operations. Business state and retries live in native services. */
export const sendRuntimeMessage = (message: unknown) =>
	Effect.tryPromise({
		try: () => browser.runtime.sendMessage<unknown>(message),
		catch: (cause) => new BrowserSdkError({ operation: "runtime.sendMessage", cause }),
	});
export const getStored = (area: "local" | "session", key: string) =>
	Effect.tryPromise({
		try: () => browser.storage[area].get(key),
		catch: (cause) => new BrowserSdkError({ operation: `storage.${area}.get`, cause }),
	});
export const setStored = (area: "local" | "session", values: Record<string, unknown>) =>
	Effect.tryPromise({
		try: () => browser.storage[area].set(values),
		catch: (cause) => new BrowserSdkError({ operation: `storage.${area}.set`, cause }),
	});
export const removeStored = (key: string) =>
	Effect.tryPromise({
		try: () => browser.storage.local.remove(key),
		catch: (cause) => new BrowserSdkError({ operation: "storage.local.remove", cause }),
	});
export const readBrowserCommands = () =>
	Effect.tryPromise({
		try: () => browser.commands.getAll(),
		catch: (cause) => new BrowserSdkError({ operation: "commands.getAll", cause }),
	});
export const readActiveTabs = () =>
	Effect.tryPromise({
		try: () => browser.tabs.query({ active: true, currentWindow: true }),
		catch: (cause) => new BrowserSdkError({ operation: "tabs.query", cause }),
	});
export const writeClipboard = (text: string) =>
	Effect.tryPromise({
		try: () => navigator.clipboard.writeText(text),
		catch: (cause) => new BrowserSdkError({ operation: "clipboard.writeText", cause }),
	});
const origins = ["https://open.spotify.com/*", "https://dynamoi.com/*"];
export const containsSiteAccess = () =>
	Effect.tryPromise({
		try: () => browser.permissions.contains({ origins }),
		catch: (cause) => new BrowserSdkError({ operation: "permissions.contains", cause }),
	});
export const requestSiteAccess = () =>
	Effect.tryPromise({
		try: () => browser.permissions.request({ origins }),
		catch: (cause) => new BrowserSdkError({ operation: "permissions.request", cause }),
	});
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
