import * as Layer from "effect/Layer";
import * as Match from "effect/Match";
import * as Schema from "effect/Schema";
import { Command, Component, UiSchema } from "effect/ui";
import { Html, HtmlCommand } from "effect/ui/html";
import SiteAccess from "../../components/SiteAccess";
import { BloomMark } from "../../components/icons";
import { ArtistStateSchema, CardStateSchema, ReleaseCard } from "../../components/ReleaseCard";
import { ArtistResultSchema, LookupResultSchema } from "../../lib/api";
import { t } from "../../lib/i18n";
import { HistorySchema, RatingStateSchema } from "../../lib/storage";
import {
	LookupTargetSchema,
	targetFromInput,
	targetKey,
	type LookupTarget,
} from "../../lib/target";
import { LookupRelease, ReadActiveTarget, ReadHistory, ReadShortcut } from "../../lib/ui-services";

const Message = UiSchema.TaggedEnum({
	Changed: { value: Schema.String },
	Submitted: {},
	Selected: { target: LookupTargetSchema },
	Retry: {},
	Snapshot: { state: LookupResultSchema, rating: RatingStateSchema },
	Artist: { artist: ArtistResultSchema },
	History: { history: HistorySchema },
	ClearHistory: {},
	Shortcut: { value: Schema.String },
	ActiveTarget: { target: Schema.NullOr(LookupTargetSchema) },
	FocusDone: {},
});
const InputRef = Html.ref("dynamoi-lookup-input", "input");
const Popup = Html.component({
	name: "ExtensionPopup",
	model: Schema.Struct({
		input: Schema.String,
		invalid: Schema.Boolean,
		target: Schema.NullOr(LookupTargetSchema),
		state: CardStateSchema,
		artist: ArtistStateSchema,
		history: HistorySchema,
		shortcut: Schema.String,
	}),
	message: Message,
})
	.make({
		init: ($) =>
			$.set({
				input: "",
				invalid: false,
				target: null,
				state: { status: "loading" },
				artist: { status: "none" },
				history: [],
				shortcut: "Alt+Shift+D",
			})
				.run(
					ReadHistory.make({ clear: false }).pipe(
						Command.map((history) => Message.History({ history })),
					),
				)
				.run(ReadShortcut.make().pipe(Command.map((value) => Message.Shortcut({ value }))))
				.run(
					ReadActiveTarget.make().pipe(Command.map((target) => Message.ActiveTarget({ target }))),
				),
		update: ($, message) => {
			const start = (target: LookupTarget) =>
				$.evolve({
					target,
					invalid: false,
					state: { status: "loading" },
					artist: { status: "none" },
				}).run(LookupRelease.make({ target }));
			return Match.valueTags(message, {
				Changed: ({ value }) => $.evolve({ input: value, invalid: false }),
				Submitted: () => {
					const target = targetFromInput($.model.input);
					return target
						? start(target)
						: $.evolve({ invalid: true }).run(
								HtmlCommand.focus(InputRef, () => Message.FocusDone()),
							);
				},
				Selected: ({ target }) => start(target),
				Retry: () => ($.model.target ? start($.model.target) : $),
				ActiveTarget: ({ target }) => (target && !$.model.target ? start(target) : $),
				Snapshot: ({ state }) =>
					$.evolve({
						state,
						artist:
							state.status === "found" && state.release.artistKey
								? { status: "loading" }
								: { status: "none" },
					}).run(
						ReadHistory.make({ clear: false }).pipe(
							Command.map((history) => Message.History({ history })),
						),
					),
				Artist: ({ artist }) => $.evolve({ artist }),
				History: ({ history }) => $.evolve({ history }),
				ClearHistory: () =>
					$.run(
						ReadHistory.make({ clear: true }).pipe(
							Command.map((history) => Message.History({ history })),
						),
					),
				Shortcut: ({ value }) => $.evolve({ shortcut: value }),
				FocusDone: () => $,
			});
		},
		view: (h, model) =>
			h.main.class("popup").children(
				h.header
					.class("popup-head")
					.children(
						h.a
							.class("kbd-focus brand")
							.attr(
								"href",
								"https://dynamoi.com/?utm_source=chrome-extension&utm_medium=extension&utm_campaign=popup",
							)
							.attr("target", "_blank")
							.attr("rel", "noopener noreferrer")
							.children(
								BloomMark(h, "brand-mark"),
								h.img.class("brand-word").attr("alt", "Dynamoi").attr("src", "/dynamoi-wordmark.svg"),
							),
					),
				import.meta.env.FIREFOX ? SiteAccess(h, {}) : null,
				h.form
					.class("lookup")
					.prop("noValidate", true)
					.on("submit", Message.Submitted(), { preventDefault: true })
					.children(
						h.label.class("kicker").attr("for", "dynamoi-lookup-input").children(t("popupInputLabel")),
						h.div.class("lookup-row").children(
							h.input
								.ref(InputRef)
								.class("kbd-focus lookup-input")
								.attr("id", "dynamoi-lookup-input")
								.attr("aria-invalid", model.invalid ? "true" : "false")
								.attr("aria-describedby", model.invalid ? "dynamoi-lookup-error" : undefined)
								.attr("autocomplete", "off")
								.attr("placeholder", t("popupPlaceholder"))
								.prop("spellcheck", false)
								.value(model.input)
								.on("input", ({ value }) => Message.Changed({ value })),
							h.button.attr("type", "submit").class("kbd-focus cta lookup-submit").children(t("popupSubmit")),
						),
						model.invalid
							? h.p
									.class("lookup-error")
									.attr("id", "dynamoi-lookup-error")
									.children(t("popupInvalid"))
							: null,
					),
				model.target
					? h.div
							.class("popup-result")
							.children(
								ReleaseCard(h, {
									key: targetKey(model.target),
									props: {
										artist: model.artist,
										state: model.state,
										target: model.target,
										showRating: false,
									},
									onEmit: {
										Retry: () => Message.Retry(),
										DismissRating: () => undefined,
										Rate: () => undefined,
									},
								}),
							)
					: null,
				h.section
					.class("recent")
					.attr("aria-labelledby", "recent-heading")
					.children(
						h.div
							.class("recent-head")
							.children(
								h.h2.class("kicker").attr("id", "recent-heading").children(t("popupRecent")),
								model.history.length
									? h.button
											.attr("type", "button")
											.class("kbd-focus recent-clear")
											.on("click", Message.ClearHistory())
											.children(t("popupClearHistory"))
									: null,
							),
						model.history.length
							? h.ul.class("recent-list").children(
									...model.history.map((entry) =>
										h.li.key(targetKey(entry.target)).children(
											h.button
												.attr("type", "button")
												.class("kbd-focus recent-item")
												.on("click", Message.Selected({ target: entry.target }))
												.children(
													h.span
														.class("recent-main")
														.children(
															h.span.class("recent-name").children(entry.name ?? t("untitled")),
															h.span.class("note recent-artists").children(entry.artists.join(", ")),
														),
													entry.code ? h.span.class("tabular recent-code").children(entry.code) : null,
												),
										),
									),
								)
							: h.p.class("muted recent-empty").children(t("popupEmptyHistory")),
					),
				h.footer
					.class("popup-foot")
					.children(
						h.span.children(t("shortcutHint", model.shortcut)),
						h.a
							.class("kbd-focus")

							.attr(
								"href",
								"https://dynamoi.com/?utm_source=chrome-extension&utm_medium=extension&utm_campaign=popup",
							)
							.attr("target", "_blank")
							.attr("rel", "noopener noreferrer")
							.children("dynamoi.com"),
					),
			),
	})
	.pipe(
		Component.provide(
			Layer.mergeAll(
				LookupRelease.layer,
				ReadHistory.layer,
				ReadShortcut.layer,
				ReadActiveTarget.layer,
			),
		),
	);
export default Popup;
