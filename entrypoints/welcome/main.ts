import { mountExtension } from "../../lib/mount.entrypoint";
import * as Layer from "effect/Layer";
import { BrowserHost } from "effect/ui/html";
import { uiLanguage } from "../../lib/i18n";
import Welcome from "./Welcome";
document.documentElement.lang = uiLanguage();
const container = document.getElementById("app");
if (container) {
	const unmount = mountExtension(
		Layer.launch(BrowserHost.mount(Welcome, {}, container)),
	);
	window.addEventListener("pagehide", unmount, { once: true });
}
