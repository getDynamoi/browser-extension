import * as Effect from "effect/Effect";
import * as Match from "effect/Match";
import * as Schema from "effect/Schema";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Collapsible } from "effect/ui/kit";
import { ArtistResultSchema, LookupResultSchema, type Release, type Sound } from "../lib/api";
import { formatCalendarDate, formatReleaseDate, t } from "../lib/i18n";
import {
	camelot,
	countryFlag,
	countryName,
	formatCompact,
	formatDuration,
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
				.class(`kbd-focus copy ${h.props.className}`)
				.attr("aria-label", h.props.caption ? undefined : t("copyField", h.props.label))
				.on("click", CopyMessage.Clicked())
				.children(
					model.copied
						? CheckIcon(h, "copy-icon copy-done")
						: CopyIcon(h, "copy-icon"),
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
		.class("fact")
		.children(
			h.dt.children(label),
			h.dd.children(value, note ? h.span.class("note fact-note").children(note) : null),
			copyable
				? copy(h, label, value, "copy-fact")
				: h.span.class("fact-spacer").attr("aria-hidden", "true"),
		);
}
function sectionHeading<M>(h: Html.H<M>, id: string, title: string, aside?: string | null) {
	return h.div
		.class("heading")
		.children(
			h.h3.class("kicker").attr("id", id).children(title),
			aside ? h.span.class("note").children(aside) : null,
		);
}
function meter<M>(h: Html.H<M>, label: string, value: number) {
	const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
	return [
		h.span.class("muted").children(label),
		h.span
			.class("meter")
			.attrs({
				"aria-label": label,
				"aria-valuemax": "100",
				"aria-valuemin": "0",
				"aria-valuenow": String(pct),
				role: "meter",
			})
			.children(h.span.class("meter-fill").attr("style", `width:${pct}%`)),
		h.span.class("tabular meter-value").children(String(pct)),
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
				.class("sound-stats")
				.children(
					...stats.map(([value, label]) =>
						h.div
							.key(label)
							.children(
								h.dt.class("note").children(label),
								h.dd.class("tabular").children(value),
							),
					),
				),
			h.div
				.class("meters")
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
		const asOf = artist?.listenersAsOf ? formatCalendarDate(artist.listenersAsOf, "short") : null;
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
								h.button.class("kbd-focus artist-toggle"),
							)
							.children(
								h.span
									.class("artist-main")
									.children(
										h.span.class("artist-name").children(artist?.name ?? h.props.name),
										artist
											? summary
												? h.span.class("note tabular artist-summary").children(summary)
												: null
											: h.span.class("skeleton artist-loading").attr("aria-hidden", "true"),
									),
								canOpen ? ChevronIcon(h, model.open ? "chevron is-open" : "chevron") : null,
							),
						panel.panel(h.div.class("artist-panel"))?.children(
							artist?.genres.length
								? h.p.class("artist-genres").children(artist.genres.join(", "))
								: null,
							artist?.topCities.length
								? h.div.children(
										sectionHeading(
											h,
											"dynamoi-cities",
											t("artistTopCities"),
											asOf ? t("asOf", asOf) : null,
										),
										h.ol
											.class("cities")
											.attr("aria-labelledby", "dynamoi-cities")
											.children(
												...artist.topCities.map((city) =>
													h.li
														.key(`${city.country}:${city.city}`)
														.children(
															h.span
																.class("city")
																.children(
																	h.span
																		.attr("aria-hidden", "true")
																		.children(`${countryFlag(city.country)} `),
																	city.city,
																),
															h.span
																.class("muted tabular")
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
	return h.div.class("release").children(
		h.div.children(
			h.h2.class("release-title").children(release.name ?? t("untitled")),
			h.p.class("muted release-by").children(artists ? `${kind} · ${artists}` : kind),
			release.explicit || meta.length
				? h.p
						.class("muted tabular release-meta")
						.children(
							release.explicit
								? h.span.class("release-explicit").children(t("explicit"))
								: null,
							release.explicit && meta.length
								? h.span.attr("aria-hidden", "true").children("·")
								: null,
							meta.join(" · "),
						)
				: null,
		),
		h.div
			.class("code-box")
			.children(
				h.div
					.class("code-main")
					.children(
						h.p.class("kicker").children(codeLabel),
						code
							? h.p.class("tabular code-value").children(code)
							: h.p.class("muted code-missing").children(t("notAvailable")),
					),
				code ? copy(h, codeLabel, code, "copy-code") : null,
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
					h.h3.class("kicker").attr("id", "dynamoi-also-on").children(t("alsoOn")),
					h.ul.class("stores").children(
						...storeLinks.map((link) =>
							h.li.key(link.service).children(
								h.a
									.class("kbd-focus store")
									.attr("href", link.url)
									.attr("target", "_blank")
									.attr("rel", "noopener noreferrer")
									.children(
										serviceName(link.service),
										ExternalIcon(h, "store-icon"),
										h.span.class("sr-only").children(t("opensInNewTab")),
									),
							),
						),
					),
				)
			: null,
		h.div.class("release-actions").children(
			copy(h, t("copySheet"), releaseSheet(release, spotifyUrl), "copy-sheet", t("copySheet")),
			h.a
				.class("kbd-focus promote")
				.attr("href", promotion)
				.attr("target", "_blank")
				.attr("rel", "noopener noreferrer")
				.attr("aria-label", `${t("promote")} ${t("opensInNewTab")}`)
				.children(
					t("promoteShort"),
					ExternalIcon(h, "promote-icon"),
					h.span.class("sr-only").children(t("opensInNewTab")),
				),
		),
	);
}
function skeleton<M>(h: Html.H<M>) {
	return h.div
		.class("loading")
		.attr("aria-busy", "true")
		.children(
			h.p.class("sr-only").attr("role", "status").children(t("loading")),
			h.div
				.attr("aria-hidden", "true")
				.children(h.div.class("skeleton sk-title"), h.div.class("skeleton sk-subtitle")),
			h.div
				.class("loading-code")
				.attr("aria-hidden", "true")
				.children(h.div.class("skeleton sk-label"), h.div.class("skeleton sk-code")),
			h.div
				.class("loading-lines")
				.attr("aria-hidden", "true")
				.children(h.div.class("skeleton sk-line"), h.div.class("skeleton sk-line-short")),
			h.div
				.class("loading-chips")
				.attr("aria-hidden", "true")
				.children(
					h.div.class("skeleton sk-chip"),
					h.div.class("skeleton sk-chip"),
					h.div.class("skeleton sk-chip"),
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
									h.h2.class("state-title").children(t(error[0])),
									h.p.class("muted state-body").children(t(error[1])),
									state.status !== "not_found"
										? h.button
												.attr("type", "button")
												.class("kbd-focus retry")
												.on("click", Message.Retry())
												.children(t("retry"))
										: null,
								)
						: null,
			showRating && state.status === "found"
				? h.div
						.class("rate")
						.children(
							h.p.class("muted").children(t("ratePrompt")),
							h.div
								.class("rate-actions")
								.children(
									h.button
										.attr("type", "button")
										.class("kbd-focus rate-yes")
										.on("click", Message.Rate())
										.children(t("rateAction")),
									h.button
										.attr("type", "button")
										.class("kbd-focus rate-no")

										.on("click", Message.DismissRating())
										.children(t("rateDismiss")),
								),
						)
				: null,
		);
	},
});
