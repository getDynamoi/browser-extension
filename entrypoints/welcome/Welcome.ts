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
			h.main.class("mx-auto max-w-[40rem] px-6 pt-[12svh] pb-16").children(
				h.div
					.class("flex items-center gap-3")
					.children(
						BloomMark(h, "size-10"),
						h.img.class("h-6 w-auto").attr("alt", "Dynamoi").attr("src", "/dynamoi-wordmark.svg"),
					),
				h.h1
					.class("mt-10 text-title font-semibold tracking-[-0.01em] text-balance")
					.children(t("welcomeTitle")),
				h.p.class("mt-3 max-w-[60ch] text-section text-muted").children(t("welcomeBody")),
				import.meta.env.FIREFOX ? SiteAccess(h, {}) : null,
				h.ol.class("mt-10 space-y-6").children(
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
							.children(
								h.h2.class("text-section font-semibold").children(title),
								h.p.class("mt-1 max-w-[60ch] text-body text-muted").children(body),
							),
					),
				),
				h.div
					.class("mt-10 rounded-md bg-surface px-5 py-4")
					.children(
						h.h2.class("text-body font-semibold").children(t("welcomePrivacyTitle")),
						h.p.class("mt-1 max-w-[62ch] text-body text-muted").children(t("welcomePrivacyBody")),
					),
				h.div
					.class("mt-10 flex flex-wrap items-center gap-x-6 gap-y-3")
					.children(
						h.a
							.class(
								"kbd-focus inline-flex min-h-11 items-center rounded-sm bg-ember px-5 text-body font-semibold text-ink transition-colors duration-150 hover:bg-ember-hi",
							)
							.attr("href", "https://open.spotify.com")
							.children(t("welcomeCta")),
						h.a
							.class(
								"kbd-focus rounded-sm text-body text-muted underline-offset-4 hover:text-text hover:underline",
							)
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
