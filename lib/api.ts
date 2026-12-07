import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { HttpClient } from "effect/http";
import { ItemTypeSchema, type LookupTarget } from "./target";

/** Audio analysis of the page's own track version; values 0..1 except bpm. */
const SoundSchema = Schema.Struct({
	bpm: Schema.Number,
	danceability: Schema.Number,
	energy: Schema.Number,
	key: Schema.Number,
	mode: Schema.Literals([0, 1]),
	valence: Schema.Number,
});
export type Sound = typeof SoundSchema.Type;
const PlaylistReachSchema = Schema.Struct({
	asOf: Schema.String,
	count: Schema.Number,
	editorial: Schema.Number,
});
const ArtistProfileSchema = Schema.Struct({
	country: Schema.NullOr(Schema.String),
	genres: Schema.Array(Schema.String),
	listenersAsOf: Schema.NullOr(Schema.String),
	monthlyListeners: Schema.NullOr(Schema.Number),
	name: Schema.String,
	topCities: Schema.Array(
		Schema.Struct({ city: Schema.String, country: Schema.String, listeners: Schema.Number }),
	),
});
const ReleaseSchema = Schema.Struct({
	artistKey: Schema.optionalKey(Schema.NullOr(Schema.String)),
	artists: Schema.Array(Schema.String),
	distributor: Schema.optionalKey(Schema.NullOr(Schema.String)),
	durationSec: Schema.optionalKey(Schema.NullOr(Schema.Number)),
	explicit: Schema.optionalKey(Schema.NullOr(Schema.Boolean)),
	playlists: Schema.optionalKey(Schema.NullOr(PlaylistReachSchema)),
	pLine: Schema.optionalKey(Schema.NullOr(Schema.String)),
	producers: Schema.optionalKey(Schema.Array(Schema.String)),
	sound: Schema.optionalKey(Schema.NullOr(SoundSchema)),
	totalTracks: Schema.optionalKey(Schema.NullOr(Schema.Number)),
	isrc: Schema.NullOr(Schema.String),
	itemType: ItemTypeSchema,
	label: Schema.NullOr(Schema.String),
	links: Schema.Array(Schema.Struct({ service: Schema.String, url: Schema.String })),
	name: Schema.NullOr(Schema.String),
	releaseDate: Schema.NullOr(Schema.String),
	upc: Schema.NullOr(Schema.String),
});
export type Release = typeof ReleaseSchema.Type;
export const LookupResultSchema = Schema.Union([
	Schema.Struct({ status: Schema.Literal("found"), release: ReleaseSchema }),
	Schema.Struct({ status: Schema.Literals(["not_found", "limited", "unavailable", "offline"]) }),
]);
export const ArtistResultSchema = Schema.Union([
	Schema.Struct({ status: Schema.Literal("found"), artist: ArtistProfileSchema }),
	Schema.Struct({ status: Schema.Literal("none") }),
]);
const API_URL =
	import.meta.env.MODE === "development"
		? "http://localhost:3000/api/dynamoi-extension"
		: "https://dynamoi.com/api/dynamoi-extension";
const LOOKUP_TIMEOUT_MS = 12_000;

export const fetchArtist = Effect.fn("extension.fetchArtist")(
	function* (artistKey: string) {
		const client = yield* HttpClient.HttpClient;
		const response = yield* client.get(
			`${API_URL}?section=artist&artist=${encodeURIComponent(artistKey)}`,
		);
		if (response.status < 200 || response.status >= 300) return { status: "none" } as const;
		const body = yield* response.json.pipe(
			Effect.flatMap(Schema.decodeUnknownEffect(Schema.Struct({ data: ArtistProfileSchema }))),
		);
		return { status: "found", artist: body.data } as const;
	},
	(effect) =>
		effect.pipe(
			Effect.provideService(HttpClient.TracerPropagationEnabled, false),
			Effect.timeout(LOOKUP_TIMEOUT_MS),
			Effect.orElseSucceed(() => ({ status: "none" }) as const),
		),
);

export const fetchRelease = Effect.fn("extension.fetchRelease")(
	function* (target: LookupTarget) {
		const query =
			target.by === "spotify"
				? `itemType=${target.itemType}&id=${encodeURIComponent(target.value)}`
				: `code=${encodeURIComponent(target.value)}`;
		const client = yield* HttpClient.HttpClient;
		const response = yield* client.get(`${API_URL}?${query}`);
		if (response.status === 404) return { status: "not_found" } as const;
		if (response.status === 429) return { status: "limited" } as const;
		if (response.status < 200 || response.status >= 300) return { status: "unavailable" } as const;
		const body = yield* response.json.pipe(
			Effect.flatMap(Schema.decodeUnknownEffect(Schema.Struct({ data: ReleaseSchema }))),
			Effect.orElseSucceed(() => null),
		);
		return body
			? ({ status: "found", release: body.data } as const)
			: ({ status: "unavailable" } as const);
	},
	(effect) =>
		effect.pipe(
			Effect.provideService(HttpClient.TracerPropagationEnabled, false),
			Effect.timeout(LOOKUP_TIMEOUT_MS),
			Effect.orElseSucceed(
				() =>
					({
						status:
							typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "unavailable",
					}) as const,
			),
		),
);
