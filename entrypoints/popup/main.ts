import { Effect, Fiber, Layer } from "effect";
import { BrowserHost } from "effect/ui/html";
import { uiLanguage } from "../../lib/i18n";
import Popup from "./Popup";
document.documentElement.lang = uiLanguage();
const container = document.getElementById("app");
if (container) {
	const fiber = Effect.runFork(Layer.launch(BrowserHost.mount(Popup, {}, container)));
	window.addEventListener(
		"pagehide",
		() => {
			Effect.runFork(Fiber.interrupt(fiber));
		},
		{ once: true },
	);
}
