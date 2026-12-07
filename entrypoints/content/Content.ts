import * as Layer from "effect/Layer";
import * as Match from "effect/Match";
import * as Schema from "effect/Schema";
import { Component, Subscription, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { ArtistResultSchema, LookupResultSchema } from "../../lib/api";
import { contentEvents } from "../../lib/content-events";
import { RatingStateSchema, RATING_AFTER_LOOKUPS, STORE_REVIEW_URL } from "../../lib/storage";
import { LookupTargetSchema, targetFromSpotifyPath, targetKey } from "../../lib/target";
import { FinishRating, LookupRelease, ReportPage } from "../../lib/ui-services";
import { Card, CardModelSchema } from "./Card";
const Message = UiSchema.TaggedEnum({
	Navigation: { pathname: Schema.String },
	Toggle: {},
	Close: {},
	DismissRating: {},
	Rate: {},
	Retry: {},
	Snapshot: { state: LookupResultSchema, rating: RatingStateSchema },
	Artist: { artist: ArtistResultSchema },
});
const Content = Html.component({
	name: "ExtensionContent",
	props: Schema.Struct({ wordmarkUrl: Schema.String }),
	model: Schema.Struct({
		target: Schema.NullOr(LookupTargetSchema),
		hidden: Schema.Boolean,
		autoFocus: Schema.Boolean,
		card: CardModelSchema,
	}),
	message: Message,
})
	.make({
		init: ($) => {
			const target = targetFromSpotifyPath(window.location.pathname);
			return $.set({
				target,
				hidden: false,
				autoFocus: false,
				card: { state: { status: "loading" }, artist: { status: "none" }, showRating: false },
			})
				.run(ReportPage.make({ itemType: target?.itemType ?? null }))
				.run(LookupRelease.make({ target }));
		},
		update: ($, message) =>
			Match.valueTags(message, {
				Navigation: ({ pathname }) => {
					const target = targetFromSpotifyPath(pathname);
					if (target && $.model.target && targetKey(target) === targetKey($.model.target)) return $;
					return $.evolve({
						target,
						hidden: false,
						autoFocus: false,
						card: { state: { status: "loading" }, artist: { status: "none" }, showRating: false },
					})
						.run(ReportPage.make({ itemType: target?.itemType ?? null }))
						.run(LookupRelease.make({ target }));
				},
				Toggle: () =>
					$.model.target ? $.evolve({ hidden: !$.model.hidden, autoFocus: $.model.hidden }) : $,
				Close: () => $.evolve({ hidden: true, autoFocus: false }),
				Retry: () =>
					$.evolve({
						card: { state: { status: "loading" }, artist: { status: "none" }, showRating: false },
					}).run(LookupRelease.make({ target: $.model.target })),
				Snapshot: ({ state, rating }) =>
					$.evolve({
						card: {
							state,
							artist:
								state.status === "found" && state.release.artistKey
									? { status: "loading" }
									: { status: "none" },
							showRating:
								!import.meta.env.FIREFOX && !rating.done && rating.lookups >= RATING_AFTER_LOOKUPS,
						},
					}),
				Artist: ({ artist }) => $.evolve({ card: { ...$.model.card, artist } }),
				DismissRating: () =>
					$.evolve({ card: { ...$.model.card, showRating: false } }).run(FinishRating.make()),
				Rate: () => {
					window.open(STORE_REVIEW_URL, "_blank", "noopener");
					return $.evolve({ card: { ...$.model.card, showRating: false } }).run(
						FinishRating.make(),
					);
				},
			}),
		subscriptions: () => [Subscription.make("spotify-navigation", contentEvents)],
		view: (h, model) =>
			h.div.children(
				model.target && !model.hidden
					? Card(h, {
							key: targetKey(model.target),
							props: {
								target: model.target,
								model: model.card,
								wordmarkUrl: h.props.wordmarkUrl,
								autoFocus: model.autoFocus,
							},
							onEmit: {
								Close: () => Message.Close(),
								Retry: () => Message.Retry(),
								DismissRating: () => Message.DismissRating(),
								Rate: () => Message.Rate(),
							},
						})
					: null,
			),
	})
	.pipe(
		Component.provide(Layer.mergeAll(LookupRelease.layer, ReportPage.layer, FinishRating.layer)),
	);
export default Content;
