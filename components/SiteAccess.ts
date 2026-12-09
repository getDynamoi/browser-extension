import * as Layer from "effect/Layer";
import * as Match from "effect/Match";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import { Command, Component, Subscription, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { siteAccessChanges } from "../lib/browser-sdk.adapter";
import { t } from "../lib/i18n";
import { ReadAccess, RequestAccess } from "../lib/ui-services";
const Message = UiSchema.TaggedEnum({
	Changed: {},
	Read: { granted: Schema.Boolean },
	Requested: {},
});
/** Firefox hosts can be withheld at install or revoked later. */
const SiteAccess = Html.component({
	name: "ExtensionSiteAccess",
	model: Schema.Struct({ granted: Schema.NullOr(Schema.Boolean) }),
	message: Message,
})
	.make({
		init: ($) =>
			$.set({ granted: null }).run(
				ReadAccess.make().pipe(Command.map((granted) => Message.Read({ granted }))),
			),
		update: ($, message) =>
			Match.valueTags(message, {
				Changed: () =>
					$.run(ReadAccess.make().pipe(Command.map((granted) => Message.Read({ granted })))),
				Read: ({ granted }) => $.evolve({ granted }),
				Requested: () =>
					$.run(RequestAccess.make().pipe(Command.map((granted) => Message.Read({ granted })))),
			}),
		subscriptions: () => [
			Subscription.make("site-access", siteAccessChanges.pipe(Stream.map(() => Message.Changed()))),
		],
		view: (h, model) =>
			h.section
				.class("mt-5")
				.attr("aria-label", t("firefoxAccessTitle"))
				.prop("hidden", model.granted !== false)
				.children(
					model.granted === false
						? h.p.class("text-body text-muted").children(t("firefoxAccessBody"))
						: null,
					model.granted === false
						? h.button
								.class(
									"kbd-focus mt-3 min-h-11 cursor-pointer rounded-sm bg-ember px-4 text-body font-semibold text-ink hover:bg-ember-hi",
								)
								.attr("type", "button")
								.on("click", Message.Requested())
								.children(t("firefoxAccessTitle"))
						: null,
				),
	})
	.pipe(Component.provide(Layer.merge(ReadAccess.layer, RequestAccess.layer)));
export default SiteAccess;
