import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Queue from "effect/Queue";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import { UiSchema } from "effect/ui";
import { browser } from "./browser-sdk.adapter";
import { ToContentSchema } from "./messages";
const ContentEvent = UiSchema.TaggedEnum({
	Navigation: { pathname: Schema.String },
	Toggle: {},
});
/** Navigation signals only: release identity is read exclusively from the page URL. */
export const contentEvents = Stream.callback<typeof ContentEvent.Type>((queue) =>
	Effect.acquireRelease(
		Effect.sync(() => {
			const changed = () => {
				Queue.offerUnsafe(queue, ContentEvent.Navigation({ pathname: window.location.pathname }));
			};
			const message = (raw: unknown) => {
				if (Option.isSome(Schema.decodeUnknownOption(ToContentSchema)(raw)))
					Queue.offerUnsafe(queue, ContentEvent.Toggle());
				return false;
			};
			const navigation =
				"navigation" in window && window.navigation instanceof EventTarget
					? window.navigation
					: null;
			navigation?.addEventListener("currententrychange", changed);
			window.addEventListener("popstate", changed);
			browser.runtime.onMessage.addListener(message);
			// Retain the existing SPA fallback: title mutations are a notification, never parsed as data.
			const observer = new MutationObserver(changed);
			const title = document.querySelector("title");
			if (title) observer.observe(title, { characterData: true, childList: true, subtree: true });
			return () => {
				navigation?.removeEventListener("currententrychange", changed);
				window.removeEventListener("popstate", changed);
				browser.runtime.onMessage.removeListener(message);
				observer.disconnect();
			};
		}),
		(dispose) => Effect.sync(dispose),
	),
);
