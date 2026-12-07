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
			.class(
				"card-root animate-card-in kbd-focus fixed top-18 right-4 z-[2147483000] max-h-[calc(100svh-6rem)] w-[22.5rem] overflow-y-auto overscroll-contain rounded-card bg-surface p-5 shadow-pop",
			)
			.attr("aria-label", t("cardLabel"))
			.attr("lang", uiLanguage())
			.attr("tabindex", "-1")
			.on("keydown", ({ key }) => (key === "Escape" ? Message.Close() : undefined))
			.children(
				h.div
					.class("mb-4 flex items-center justify-between")
					.children(
						h.a
							.class("kbd-focus -m-1 inline-flex items-center gap-2 rounded-sm p-1")
							.attr(
								"href",
								"https://dynamoi.com/?utm_source=chrome-extension&utm_medium=extension&utm_campaign=card-logo",
							)
							.attr("target", "_blank")
							.attr("rel", "noopener noreferrer")
							.children(
								BloomMark(h, "size-5"),
								h.img.class("h-3.5 w-auto").attr("alt", "Dynamoi").attr("src", h.props.wordmarkUrl),
							),
						h.button
							.attr("type", "button")
							.class(
								"kbd-focus -mr-1.5 inline-flex size-8 cursor-pointer items-center justify-center rounded-sm text-quiet transition-colors duration-150 hover:bg-hover hover:text-text",
							)
							.attr("aria-label", t("close"))
							.on("click", Message.Close())
							.children(CloseIcon(h, "size-4")),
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
