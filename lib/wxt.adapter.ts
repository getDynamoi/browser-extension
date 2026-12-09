import * as Effect from "effect/Effect";
import { createShadowRootUi } from "wxt/utils/content-script-ui/shadow-root";
import type { ContentScriptContext } from "wxt/utils/content-script-context";
import { BrowserSdkError } from "./browser-sdk.adapter";

export const createReleaseCardUi = (ctx: ContentScriptContext) =>
	Effect.tryPromise({
		try: () =>
			createShadowRootUi(ctx, {
				name: "dynamoi-release-card",
				position: "overlay",
				onMount: (container) => container,
			}),
		catch: (cause) => new BrowserSdkError({ operation: "createShadowRootUi", cause }),
	});
