import * as Effect from "effect/Effect";
import * as Match from "effect/Match";
import * as Schema from "effect/Schema";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Collapsible } from "effect/ui/kit";
import { ArtistResultSchema, LookupResultSchema, type Release, type Sound } from "../lib/api";
import { formatReleaseDate, t } from "../lib/i18n";
import {
	camelot,
	countryFlag,
	countryName,
	formatCompact,
	formatDuration,
	formatShortDate,
	keyName,
} from "../lib/music";
import { serviceName } from "../lib/services";
import { releaseSheet } from "../lib/sheet";
import { LookupTargetSchema, type LookupTarget } from "../lib/target";
import { CopyValue } from "../lib/ui-services";
import { CheckIcon, ChevronIcon, CopyIcon, ExternalIcon } from "./icons";

export const CardStateSchema = Schema.Union([
	Schema.Struct({ status: Schema.Literal("loading") }),
	LookupResultSchema,
]);
export const ArtistStateSchema = Schema.Union([
	Schema.Struct({ status: Schema.Literal("loading") }),
	ArtistResultSchema,
]);
export type ArtistState = typeof ArtistStateSchema.Type;
const CopyMessage = UiSchema.TaggedEnum({ Clicked: {}, Copied: { ok: Schema.Boolean }, Reset: {} });
const CopyEvents = UiSchema.TaggedEnum({ Announced: { text: Schema.String } });
const CopyButton = Html.component({
	name: "ExtensionCopyButton",
	props: Schema.Struct({
		label: Schema.String,
		text: Schema.String,
		className: Schema.String,
		caption: Schema.NullOr(Schema.String),
	}),
	model: Schema.Struct({ copied: Schema.Boolean }),
	message: CopyMessage,
	events: CopyEvents,
})
	.make({
		init: () => ({ copied: false }),
		update: ($, message) =>
			Match.valueTags(message, {
				Clicked: () => $.run(CopyValue.make({ text: $.props.text })),
				Copied: ({ ok }) =>
					$.evolve({ copied: ok }).emit(
						CopyEvents.Announced({ text: ok ? t("copiedField", $.props.label) : t("copyFailed") }),
					),
				Reset: () => $.evolve({ copied: false }),
			}),
		view: (h, model) =>
			h.button
				.attr("type", "button")
				.class(
					`kbd-focus inline-flex cursor-pointer items-center gap-1.5 transition-colors duration-150 ${h.props.className}`,
				)
				.attr("aria-label", h.props.caption ? undefined : t("copyField", h.props.label))
				.on("click", CopyMessage.Clicked())
				.children(
					model.copied
						? CheckIcon(h, "size-4 shrink-0 text-success")
						: CopyIcon(h, "size-4 shrink-0"),
					h.props.caption
						? h.span.children(model.copied ? t("sheetCopied") : h.props.caption)
						: null,
				),
	})
	.pipe(Component.provide(CopyValue.layer));
const Message = UiSchema.TaggedEnum({
	Announced: { text: Schema.String },
	Cleared: {},
	Retry: {},
	DismissRating: {},
	Rate: {},
});
const Events = UiSchema.TaggedEnum({ Retry: {}, DismissRating: {}, Rate: {} });
type CardMessage = typeof Message.Type;
const ClearAnnouncement = Command.make("extension/ClearAnnouncement", { mode: "switch" }, () =>
	Effect.sleep(2000).pipe(Effect.as(Message.Cleared())),
);

function copy(
	h: Html.H<CardMessage>,
	label: string,
	text: string,
	className: string,
	caption: string | null = null,
) {
	return CopyButton(h, {
		key: label,
		props: { label, text, className, caption },
		onEmit: { Announced: ({ text }) => Message.Announced({ text }) },
	});
}
function factRow(h: Html.H<CardMessage>, label: string, value: string, copyable = true, note?: string) {
	return h.div
		.key(label)
		.class("group flex min-h-9 items-center gap-3 py-0.5")
		.children(
			h.dt.class("w-20 shrink-0 text-label text-quiet").children(label),
			h.dd
				.class("min-w-0 flex-1 text-body text-text")
				.children(value, note ? h.span.class("block text-label text-muted").children(note) : null),
			copyable
				? copy(
						h,
						label,
						value,
						"size-8 justify-center rounded-sm text-quiet hover:bg-hover hover:text-text",
					)
				: h.span.class("size-8 shrink-0").attr("aria-hidden", "true"),
		);
}
function sectionHeading<M>(h: Html.H<M>, id: string, title: string, aside?: string | null) {
	return h.div
		.class("flex items-baseline justify-between gap-3")
		.children(
			h.h3.class("text-label font-semibold text-quiet").attr("id", id).children(title),
			aside ? h.span.class("text-label text-muted").children(aside) : null,
		);
}
function meter<M>(h: Html.H<M>, label: string, value: number) {
	const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
	return [
		h.span.class("text-body text-muted").children(label),
		h.span
			.class("h-1 overflow-hidden rounded-full bg-raised")
			.attrs({
				"aria-label": label,
				"aria-valuemax": "100",
				"aria-valuemin": "0",
				"aria-valuenow": String(pct),
				role: "meter",
			})
			.children(h.span.class("block h-full rounded-full bg-muted").attr("style", `width:${pct}%`)),
		h.span.class("tabular text-right text-body text-text").children(String(pct)),
	];
}
function soundSection<M>(h: Html.H<M>, sound: Sound) {
	const stats = [
		[String(Math.round(sound.bpm)), t("soundBpm")],
		[keyName(sound), t("soundKey")],
		[camelot(sound), t("soundCamelot")],
	] as const;
	return h.section
		.attr("aria-labelledby", "dynamoi-sound")
		.children(
			sectionHeading(h, "dynamoi-sound", t("soundTitle"), t("soundEstimated")),
			h.dl
				.class("mt-1.5 grid grid-cols-3 gap-x-4")
				.children(
					...stats.map(([value, label]) =>
						h.div
							.key(label)
							.class("flex flex-col-reverse")
							.children(
								h.dt.class("text-label text-muted").children(label),
								h.dd.class("tabular text-section font-semibold text-text").children(value),
							),
					),
				),
			h.div
				.class("mt-2 grid grid-cols-[6.5rem_1fr_1.75rem] items-center gap-x-3 gap-y-1")
				.children(
					...meter(h, t("soundEnergy"), sound.energy),
					...meter(h, t("soundDanceability"), sound.danceability),
					...meter(h, t("soundPositivity"), sound.valence),
				),
		);
}
const ArtistMessage = UiSchema.TaggedEnum({ Toggled: { open: Schema.Boolean } });
const ArtistSection = Html.component({
	name: "ExtensionArtist",
	props: Schema.Struct({ name: Schema.String, state: ArtistStateSchema }),
	model: Schema.Struct({ open: Schema.Boolean }),
	message: ArtistMessage,
}).make({
	init: () => ({ open: false }),
	update: ($, { open }) => $.evolve({ open }),
	view: (h, model) => {
		if (h.props.state.status === "none") return h.span.prop("hidden", true);
		const artist = h.props.state.status === "found" ? h.props.state.artist : null;
		const summary = artist
			? [
					artist.monthlyListeners !== null
						? t("artistListeners", formatCompact(artist.monthlyListeners))
						: null,
					artist.country ? `${countryFlag(artist.country)} ${countryName(artist.country)}` : null,
				]
					.filter(Boolean)
					.join(" · ")
			: null;
		const canOpen = Boolean(artist && (artist.genres.length > 0 || artist.topCities.length > 0));
		return Collapsible(h, {
			props: { open: model.open && canOpen, disabled: !canOpen },
			onEmit: { Toggled: ({ open }) => ArtistMessage.Toggled({ open }), Settled: () => undefined },
			view: (panel) =>
				panel
					.root(h.section)
					.attr("aria-busy", artist ? "false" : "true")
					.attr("aria-label", t("artistTitle"))
					.children(
						panel
							.trigger(
								h.button.class(
									"kbd-focus -mx-2 -my-1.5 flex w-[calc(100%+1rem)] cursor-pointer items-center gap-3 rounded-sm px-2 py-1.5 text-left transition-colors duration-150 enabled:hover:bg-hover disabled:cursor-default",
								),
							)
							.children(
								h.span
									.class("min-w-0 flex-1")
									.children(
										h.span
											.class("block truncate text-body font-medium text-text")
											.children(artist?.name ?? h.props.name),
										artist
											? summary
												? h.span
														.class("tabular mt-0.5 block truncate text-label text-muted")
														.children(summary)
												: null
											: h.span.class("skeleton mt-1.5 block h-3 w-44").attr("aria-hidden", "true"),
									),
								canOpen
									? ChevronIcon(
											h,
											`size-4 shrink-0 text-quiet motion-safe:transition-transform motion-safe:duration-200${model.open ? " rotate-180" : ""}`,
										)
									: null,
							),
						panel.panel(h.div.class("mt-2 space-y-3"))?.children(
							artist?.genres.length
								? h.p.class("text-body text-text").children(artist.genres.join(", "))
								: null,
							artist?.topCities.length
								? h.div.children(
										sectionHeading(
											h,
											"dynamoi-cities",
											t("artistTopCities"),
											artist.listenersAsOf
												? t("asOf", formatShortDate(artist.listenersAsOf))
												: null,
										),
										h.ol
											.class("mt-1.5 space-y-1")
											.attr("aria-labelledby", "dynamoi-cities")
											.children(
												...artist.topCities.map((city) =>
													h.li
														.key(`${city.country}:${city.city}`)
														.class("grid grid-cols-[1fr_auto] items-baseline gap-x-3")
														.children(
															h.span
																.class("truncate text-body text-text")
																.children(
																	h.span
																		.attr("aria-hidden", "true")
																		.children(`${countryFlag(city.country)} `),
																	city.city,
																),
															h.span
																.class("tabular text-body text-muted")
																.children(formatCompact(city.listeners)),
														),
												),
											),
									)
								: null,
						),
					),
		});
	},
});
function loaded(h: Html.H<CardMessage>, release: Release, target: LookupTarget, artist: ArtistState) {
	const isAlbum = release.itemType === "album",
		codeLabel = t(isAlbum ? "fieldUpc" : "fieldIsrc"),
		code = isAlbum ? release.upc : release.isrc;
	const released = formatReleaseDate(release.releaseDate),
		kind = t(isAlbum ? "kindAlbum" : "kindTrack"),
		artists = release.artists.join(", ");
	const spotifyUrl =
		target.by === "spotify"
			? `https://open.spotify.com/${target.itemType}/${target.value}`
			: (release.links.find((link) => link.service === "spotify")?.url ?? null);
	const storeLinks = release.links.filter((link) => link.service !== "spotify"),
		producers = release.producers?.join(", ");
	const meta = [
		isAlbum && release.totalTracks ? t("albumTracks", String(release.totalTracks)) : null,
		isAlbum ? released : null,
		!isAlbum && release.durationSec ? formatDuration(release.durationSec) : null,
	].filter(Boolean);
	const promotion = `https://dynamoi.com/smart-campaigns?${new URLSearchParams({ utm_campaign: "release-card", utm_content: release.itemType, utm_medium: "extension", utm_source: "chrome-extension" })}`;
	return h.div.class("space-y-4").children(
		h.div.children(
			h.h2
				.class("line-clamp-2 text-section font-semibold text-balance text-text")
				.children(release.name ?? t("untitled")),
			h.p.class("mt-1 text-body text-muted").children(artists ? `${kind} · ${artists}` : kind),
			release.explicit || meta.length
				? h.p
						.class("tabular mt-0.5 flex items-center gap-2 text-body text-muted")
						.children(
							release.explicit
								? h.span.class("font-semibold text-text").children(t("explicit"))
								: null,
							release.explicit && meta.length
								? h.span.attr("aria-hidden", "true").children("·")
								: null,
							meta.join(" · "),
						)
				: null,
		),
		h.div
			.class("flex items-center gap-3 rounded-md bg-sunken py-3 pr-2 pl-4")
			.children(
				h.div
					.class("min-w-0 flex-1")
					.children(
						h.p.class("text-label font-semibold text-quiet").children(codeLabel),
						code
							? h.p
									.class(
										"tabular mt-0.5 text-value font-medium tracking-wide break-all text-text select-all",
									)
									.children(code)
							: h.p.class("mt-0.5 text-body text-muted").children(t("notAvailable")),
					),
				code
					? copy(
							h,
							codeLabel,
							code,
							"size-10 justify-center rounded-sm text-muted hover:bg-hover hover:text-text",
						)
					: null,
			),
		release.sound ? soundSection(h, release.sound) : null,
		h.dl.children(
			release.label ? factRow(h, t("fieldLabel"), release.label) : null,
			release.distributor
				? factRow(h, t("fieldDistributor"), release.distributor, true, t("distributorNote"))
				: null,
			release.pLine ? factRow(h, t("fieldPLine"), release.pLine) : null,
			released && !isAlbum ? factRow(h, t("fieldReleased"), released) : null,
			producers ? factRow(h, t("fieldProducers"), producers) : null,
			release.playlists
				? factRow(
						h,
						t("fieldPlaylists"),
						t("playlistSummary", [
							formatCompact(release.playlists.count),
							String(release.playlists.editorial),
						]),
						false,
					)
				: null,
		),
		release.artists[0]
			? ArtistSection(h, {
					key: release.artistKey ?? release.artists[0],
					props: { name: release.artists[0], state: artist },
				})
			: null,
		storeLinks.length
			? h.section.attr("aria-labelledby", "dynamoi-also-on").children(
					h.h3
						.class("text-label font-semibold text-quiet")
						.attr("id", "dynamoi-also-on")
						.children(t("alsoOn")),
					h.ul.class("mt-2 flex flex-wrap gap-1.5").children(
						...storeLinks.map((link) =>
							h.li.key(link.service).children(
								h.a
									.class(
										"kbd-focus inline-flex items-center gap-1 rounded-sm bg-raised px-2.5 py-1.5 text-body text-text transition-colors duration-150 hover:bg-hover",
									)
									.attr("href", link.url)
									.attr("target", "_blank")
									.attr("rel", "noopener noreferrer")
									.children(
										serviceName(link.service),
										ExternalIcon(h, "size-3 text-quiet"),
										h.span.class("sr-only").children(t("opensInNewTab")),
									),
							),
						),
					),
				)
			: null,
		h.div.class("flex flex-wrap items-center justify-between gap-x-4 gap-y-2").children(
			copy(
				h,
				t("copySheet"),
				releaseSheet(release, spotifyUrl),
				"min-h-9 rounded-sm bg-raised px-3 text-body font-medium text-text hover:bg-hover",
				t("copySheet"),
			),
			h.a
				.class(
					"kbd-focus inline-flex min-h-9 items-center gap-1 rounded-sm text-body text-ember underline-offset-4 hover:text-ember-hi hover:underline",
				)
				.attr("href", promotion)
				.attr("target", "_blank")
				.attr("rel", "noopener noreferrer")
				.attr("aria-label", `${t("promote")} ${t("opensInNewTab")}`)
				.children(
					t("promoteShort"),
					ExternalIcon(h, "size-3"),
					h.span.class("sr-only").children(t("opensInNewTab")),
				),
		),
	);
}
function skeleton<M>(h: Html.H<M>) {
	return h.div
		.class("space-y-5")
		.attr("aria-busy", "true")
		.children(
			h.p.class("sr-only").attr("role", "status").children(t("loading")),
			h.div
				.attr("aria-hidden", "true")
				.children(h.div.class("skeleton h-5 w-3/4"), h.div.class("skeleton mt-2 h-4 w-1/2")),
			h.div
				.class("rounded-md bg-sunken px-4 py-3")
				.attr("aria-hidden", "true")
				.children(h.div.class("skeleton h-3.5 w-10"), h.div.class("skeleton mt-2 h-6 w-48")),
			h.div
				.class("space-y-3")
				.attr("aria-hidden", "true")
				.children(h.div.class("skeleton h-4 w-2/3"), h.div.class("skeleton h-4 w-1/2")),
			h.div
				.class("flex gap-1.5")
				.attr("aria-hidden", "true")
				.children(
					h.div.class("skeleton h-8 w-24"),
					h.div.class("skeleton h-8 w-28"),
					h.div.class("skeleton h-8 w-16"),
				),
		);
}
const MESSAGE_KEYS = {
	limited: ["limitedTitle", "limitedBody"],
	not_found: ["notFoundTitle", "notFoundBody"],
	offline: ["offlineTitle", "offlineBody"],
	unavailable: ["unavailableTitle", "unavailableBody"],
} as const;
/** Native keyed children keep copy controls intact while artist data or rating state changes. */
export const ReleaseCard = Html.component({
	name: "ExtensionReleaseCard",
	props: Schema.Struct({
		artist: ArtistStateSchema,
		showRating: Schema.Boolean,
		state: CardStateSchema,
		target: LookupTargetSchema,
	}),
	model: Schema.Struct({ announcement: Schema.String }),
	message: Message,
	events: Events,
}).make({
	init: () => ({ announcement: "" }),
	update: ($, message) =>
		Match.valueTags(message, {
			Announced: ({ text }) => $.evolve({ announcement: text }).run(ClearAnnouncement.make()),
			Cleared: () => $.evolve({ announcement: "" }),
			Retry: () => $.emit(Events.Retry()),
			DismissRating: () => $.emit(Events.DismissRating()),
			Rate: () => $.emit(Events.Rate()),
		}),
	view: (h, model) => {
		const { state, target, artist, showRating } = h.props;
		const error =
			state.status !== "loading" && state.status !== "found" ? MESSAGE_KEYS[state.status] : null;
		return h.div.children(
			h.p
				.class("sr-only")
				.attrs({ "aria-live": "polite", role: "status" })
				.children(model.announcement),
			state.status === "found"
				? loaded(h, state.release, target, artist)
				: state.status === "loading"
					? skeleton(h)
					: error
						? h.div
								.attr("role", "status")
								.children(
									h.h2.class("text-section font-semibold text-text").children(t(error[0])),
									h.p.class("mt-1 max-w-[34ch] text-body text-muted").children(t(error[1])),
									state.status !== "not_found"
										? h.button
												.attr("type", "button")
												.class(
													"kbd-focus mt-4 min-h-9 cursor-pointer rounded-sm bg-raised px-3 text-body font-medium text-text transition-colors duration-150 hover:bg-hover",
												)
												.on("click", Message.Retry())
												.children(t("retry"))
										: null,
								)
						: null,
			showRating && state.status === "found"
				? h.div
						.class("mt-5 rounded-md bg-sunken px-4 py-3")
						.children(
							h.p.class("text-body text-muted").children(t("ratePrompt")),
							h.div
								.class("mt-2 flex gap-2")
								.children(
									h.button
										.attr("type", "button")
										.class(
											"kbd-focus min-h-9 cursor-pointer rounded-sm px-2 text-body font-medium text-ember hover:text-ember-hi",
										)
										.on("click", Message.Rate())
										.children(t("rateAction")),
									h.button
										.attr("type", "button")
										.class(
											"kbd-focus min-h-9 cursor-pointer rounded-sm px-2 text-body text-muted hover:text-text",
										)
										.on("click", Message.DismissRating())
										.children(t("rateDismiss")),
								),
						)
				: null,
		);
	},
});
