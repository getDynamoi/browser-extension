import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as Layer from "effect/Layer";
import { BrowserHost } from "effect/ui/html";
import { createShadowRootUi } from "wxt/utils/content-script-ui/shadow-root";
import type { ContentScriptContext } from "wxt/utils/content-script-context";
import { defineContentScript } from "wxt/utils/define-content-script";
import { browser, BrowserSdkError } from "../../lib/browser-sdk";
import Content from "./Content";
import "./style.css";
const FONT_STYLE_ID = "dynamoi-extension-font";
/** Shadow roots cannot load @font-face, so this host declares the face once. */
function ensureFont() {
	if (document.getElementById(FONT_STYLE_ID)) return;
	const style = document.createElement("style");
	style.id = FONT_STYLE_ID;
	style.textContent = `@font-face{font-family:"Dynamoi Inter";font-style:normal;font-weight:100 900;font-display:swap;src:url("${browser.runtime.getURL("/fonts/inter-variable-latin.woff2")}") format("woff2");}`;
	document.head.append(style);
}
const createReleaseCardUi = (ctx: ContentScriptContext) =>
	Effect.tryPromise({
		try: () =>
			createShadowRootUi(ctx, {
				name: "dynamoi-release-card",
				position: "overlay",
				onMount: (container) => container,
			}),
		catch: (cause) => new BrowserSdkError({ operation: "createShadowRootUi", cause }),
	});

/** WXT owns shadow-root creation; the Effect scope owns the mounted UI and listeners. */
export default defineContentScript({
	matches: ["https://open.spotify.com/*"],
	cssInjectionMode: "ui",
	main(ctx) {
		const fiber = Effect.runFork(
			Effect.scoped(
				Effect.gen(function* () {
					ensureFont();
					const ui = yield* createReleaseCardUi(ctx);
					yield* Effect.acquireRelease(
						Effect.sync(() => ui.mount()),
						() => Effect.sync(() => ui.remove()),
					);
					return yield* Layer.launch(
						BrowserHost.mount(
							Content,
							{ wordmarkUrl: browser.runtime.getURL("/dynamoi-wordmark.svg") },
							ui.uiContainer,
							{ head: false },
						),
					);
				}),
			),
		);
		ctx.onInvalidated(() => {
			Effect.runFork(Fiber.interrupt(fiber));
		});
	},
});
