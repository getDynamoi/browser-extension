import { createShadowRootUi } from "wxt/utils/content-script-ui/shadow-root";
import type { ContentScriptContext } from "wxt/utils/content-script-context";
import { browserOperation } from "./browser-sdk.adapter";

export const createReleaseCardUi = (ctx: ContentScriptContext) =>
	browserOperation("createShadowRootUi", () =>
		createShadowRootUi(ctx, {
			name: "dynamoi-release-card",
			position: "overlay",
			onMount: (container) => container,
		}),
	);
