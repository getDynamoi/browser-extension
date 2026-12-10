import * as Schema from "effect/Schema";
import { Command, Component, Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import SiteAccess from "../../components/SiteAccess";
import { BloomMark } from "../../components/icons";
import { t } from "../../lib/i18n";
import { ReadShortcut } from "../../lib/ui-services";
const Message = UiSchema.TaggedEnum({ Shortcut: { value: Schema.String } });
const Welcome = Html.component({
	name: "ExtensionWelcome",
	model: Schema.Struct({ shortcut: Schema.String }),
	message: Message,
})
	.make({
		init: ($) =>
			$.set({ shortcut: "Alt+Shift+D" }).run(
				ReadShortcut.make().pipe(Command.map((value) => Message.Shortcut({ value }))),
			),
		update: ($, { value }) => $.evolve({ shortcut: value }),
		head: () => [Head.title(t("welcomeTitle"))],
		view: (h, model) =>
			h.main.class("welcome").children(
				h.div
					.class("welcome-brand")
					.children(
						BloomMark(h, "welcome-mark"),
						h.img.class("welcome-word").attr("alt", "Dynamoi").attr("src", "/dynamoi-wordmark.svg"),
					),
				h.h1.class("welcome-title").children(t("welcomeTitle")),
				h.p.class("welcome-lede").children(t("welcomeBody")),
				import.meta.env.FIREFOX ? SiteAccess(h, {}) : null,
				h.ol.class("welcome-steps").children(
					...[
						[t("welcomeOpenTitle"), t("welcomeOpenBody")],
						[
							t("welcomePinTitle"),
							t(import.meta.env.FIREFOX ? "firefoxPinBody" : "welcomePinBody"),
						],
						[t("welcomeShortcutTitle"), t("welcomeShortcutBody", model.shortcut)],
					].map(([title, body]) =>
						h.li
							.key(title ?? "")
							.children(h.h2.children(title), h.p.class("muted").children(body)),
					),
				),
				h.div
					.class("welcome-privacy")
					.children(
						h.h2.children(t("welcomePrivacyTitle")),
						h.p.class("muted").children(t("welcomePrivacyBody")),
					),
				h.div
					.class("welcome-actions")
					.children(
						h.a
							.class("kbd-focus cta welcome-cta")
							.attr("href", "https://open.spotify.com")
							.children(t("welcomeCta")),
						h.a
							.class("kbd-focus welcome-about")

							.attr(
								"href",
								"https://dynamoi.com/?utm_source=chrome-extension&utm_medium=extension&utm_campaign=welcome",
							)
							.attr("target", "_blank")
							.attr("rel", "noopener noreferrer")
							.children(t("welcomeAbout")),
					),
			),
	})
	.pipe(Component.provide(ReadShortcut.layer));
export default Welcome;
