import * as Match from "effect/Match";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html, HtmlCommand } from "effect/ui/html";
import { BloomMark, CloseIcon } from "../../components/icons";
import { ArtistStateSchema, CardStateSchema, ReleaseCard } from "../../components/ReleaseCard";
import { t, uiLanguage } from "../../lib/i18n";
import { LookupTargetSchema } from "../../lib/target";
export const CardModelSchema = Schema.Struct({
	artist: ArtistStateSchema,
	showRating: Schema.Boolean,
	state: CardStateSchema,
});
const Message = UiSchema.TaggedEnum({
	Close: {},
	DismissRating: {},
	Rate: {},
	Retry: {},
	Focused: {},
});
const Events = UiSchema.TaggedEnum({ Close: {}, DismissRating: {}, Rate: {}, Retry: {} });
const CardRef = Html.ref("dynamoi-content-card", "aside");
/** Floating release card in the WXT shadow root; native component scope owns copy/focus work. */
export const Card = Html.component({
	name: "ExtensionCard",
	props: Schema.Struct({
		autoFocus: Schema.Boolean,
		model: CardModelSchema,
		target: LookupTargetSchema,
		wordmarkUrl: Schema.String,
	}),
	model: Schema.Struct({}),
	message: Message,
	events: Events,
}).make({
	init: ($) =>
		$.props.autoFocus
			? $.set({}).run(HtmlCommand.focus(CardRef, () => Message.Focused()))
			: $.set({}),
	update: ($, message) =>
		Match.valueTags(message, {
			Close: () => $.emit(Events.Close()),
			DismissRating: () => $.emit(Events.DismissRating()),
			Rate: () => $.emit(Events.Rate()),
			Retry: () => $.emit(Events.Retry()),
			Focused: () => $,
		}),
	view: (h) =>
		h.aside
			.ref(CardRef)
			.class("kbd-focus card")
			.attr("aria-label", t("cardLabel"))
			.attr("lang", uiLanguage())
			.attr("tabindex", "-1")
			.on("keydown", ({ key }) => (key === "Escape" ? Message.Close() : undefined))
			.children(
				h.div
					.class("card-head")
					.children(
						h.a
							.class("kbd-focus brand")
							.attr(
								"href",
								"https://dynamoi.com/?utm_source=chrome-extension&utm_medium=extension&utm_campaign=card-logo",
							)
							.attr("target", "_blank")
							.attr("rel", "noopener noreferrer")
							.children(
								BloomMark(h, "brand-mark"),
								h.img.class("brand-word").attr("alt", "Dynamoi").attr("src", h.props.wordmarkUrl),
							),
						h.button
							.attr("type", "button")
							.class("kbd-focus card-close")
							.attr("aria-label", t("close"))
							.on("click", Message.Close())
							.children(CloseIcon(h, "card-close-icon")),

					),
				ReleaseCard(h, {
					props: { ...h.props.model, target: h.props.target },
					onEmit: {
						Retry: () => Message.Retry(),
						DismissRating: () => Message.DismissRating(),
						Rate: () => Message.Rate(),
					},
				}),
			),
});
