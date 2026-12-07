import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as Layer from "effect/Layer";
import { BrowserHost } from "effect/ui/html";
import { uiLanguage } from "../../lib/i18n";
import Welcome from "./Welcome";
document.documentElement.lang = uiLanguage();
const container = document.getElementById("app");
if (container) {
	const fiber = Effect.runFork(Layer.launch(BrowserHost.mount(Welcome, {}, container)));
	window.addEventListener(
		"pagehide",
		() => {
			Effect.runFork(Fiber.interrupt(fiber));
		},
		{ once: true },
	);
}
