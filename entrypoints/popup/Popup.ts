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
			h.main.class("w-[25rem] p-5").children(
				h.header
					.class("flex items-center justify-between")
					.children(
						h.a
							.class("kbd-focus -m-1 inline-flex items-center gap-2 rounded-sm p-1")
							.attr(
								"href",
								"https://dynamoi.com/?utm_source=chrome-extension&utm_medium=extension&utm_campaign=popup",
							)
							.attr("target", "_blank")
							.attr("rel", "noopener noreferrer")
							.children(
								BloomMark(h, "size-5"),
								h.img
									.class("h-3.5 w-auto")
									.attr("alt", "Dynamoi")
									.attr("src", "/dynamoi-wordmark.svg"),
							),
					),
				import.meta.env.FIREFOX ? SiteAccess(h, {}) : null,
				h.form
					.class("mt-5")
					.prop("noValidate", true)
					.on("submit", Message.Submitted(), { preventDefault: true })
					.children(
						h.label
							.class("text-label font-semibold text-quiet")
							.attr("for", "dynamoi-lookup-input")
							.children(t("popupInputLabel")),
						h.div.class("mt-1.5 flex gap-2").children(
							h.input
								.ref(InputRef)
								.class(
									"kbd-focus min-h-10 min-w-0 flex-1 rounded-sm bg-field px-3 text-body text-text caret-ember placeholder:text-faint aria-invalid:shadow-[0_0_0_2px_var(--color-danger)]",
								)
								.attr("id", "dynamoi-lookup-input")
								.attr("aria-invalid", model.invalid ? "true" : "false")
								.attr("aria-describedby", model.invalid ? "dynamoi-lookup-error" : undefined)
								.attr("autocomplete", "off")
								.attr("placeholder", t("popupPlaceholder"))
								.prop("spellcheck", false)
								.value(model.input)
								.on("input", ({ value }) => Message.Changed({ value })),
							h.button
								.attr("type", "submit")
								.class(
									"kbd-focus min-h-10 cursor-pointer rounded-sm bg-ember px-4 text-body font-semibold text-ink transition-colors duration-150 hover:bg-ember-hi",
								)
								.children(t("popupSubmit")),
						),
						model.invalid
							? h.p
									.class("mt-2 text-label text-danger")
									.attr("id", "dynamoi-lookup-error")
									.children(t("popupInvalid"))
							: null,
					),
				model.target
					? h.div
							.class("mt-5 rounded-md bg-surface p-4")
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
					.class("mt-6")
					.attr("aria-labelledby", "recent-heading")
					.children(
						h.div
							.class("flex items-center justify-between")
							.children(
								h.h2
									.class("text-label font-semibold text-quiet")
									.attr("id", "recent-heading")
									.children(t("popupRecent")),
								model.history.length
									? h.button
											.attr("type", "button")
											.class(
												"kbd-focus cursor-pointer rounded-sm px-1 text-label text-quiet hover:text-text",
											)
											.on("click", Message.ClearHistory())
											.children(t("popupClearHistory"))
									: null,
							),
						model.history.length
							? h.ul.class("-mx-2 mt-1.5 max-h-56 overflow-y-auto overscroll-contain").children(
									...model.history.map((entry) =>
										h.li.key(targetKey(entry.target)).children(
											h.button
												.attr("type", "button")
												.class(
													"kbd-focus flex w-full cursor-pointer items-baseline gap-3 rounded-sm px-2 py-2 text-left transition-colors duration-150 hover:bg-hover",
												)
												.on("click", Message.Selected({ target: entry.target }))
												.children(
													h.span
														.class("min-w-0 flex-1")
														.children(
															h.span
																.class("block truncate text-body text-text")
																.children(entry.name ?? t("untitled")),
															h.span
																.class("block truncate text-label text-muted")
																.children(entry.artists.join(", ")),
														),
													entry.code
														? h.span
																.class("tabular shrink-0 text-label text-quiet")
																.children(entry.code)
														: null,
												),
										),
									),
								)
							: h.p.class("mt-1.5 text-body text-muted").children(t("popupEmptyHistory")),
					),
				h.footer
					.class("mt-6 flex items-center justify-between gap-3 text-label text-quiet")
					.children(
						h.span.children(t("shortcutHint", model.shortcut)),
						h.a
							.class(
								"kbd-focus shrink-0 rounded-sm underline-offset-4 hover:text-text hover:underline",
							)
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
