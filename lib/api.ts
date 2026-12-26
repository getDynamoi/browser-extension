import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { HttpClient } from "effect/http";
import { ItemTypeSchema, type LookupTarget } from "./target";

// A damaged optional field must not hide the release or artist.
const metadata = <S extends Schema.Constraint>(schema: S) =>
	Schema.NullOr(schema).pipe(Schema.catchDecoding(() => Effect.succeedSome(null)));

export const DurationSeconds = Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER }));
const count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));
const unit = Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 1 }));

/** Audio analysis of the page's own track version; values 0..1 except bpm. */
const SoundSchema = Schema.Struct({
	bpm: Schema.Finite.check(Schema.isGreaterThan(0)),
	danceability: unit,
	energy: unit,
	key: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 11 })),
	mode: Schema.Literals([0, 1]),
	valence: unit,
});
export type Sound = typeof SoundSchema.Type;
const PlaylistReachSchema = Schema.Struct({
	asOf: Schema.String,
	count: count,
	editorial: count,
});
const ArtistProfileSchema = Schema.Struct({
	country: Schema.NullOr(Schema.String),
	genres: Schema.Array(Schema.String),
	listenersAsOf: metadata(Schema.String),
	monthlyListeners: metadata(count),
	name: Schema.String,
	topCities: Schema.Array(
		Schema.Struct({ city: Schema.String, country: Schema.String, listeners: count }),
	),
});
const ReleaseSchema = Schema.Struct({
	artistKey: Schema.optionalKey(Schema.NullOr(Schema.String)),
	artists: Schema.Array(Schema.String),
	distributor: Schema.optionalKey(Schema.NullOr(Schema.String)),
	durationSec: Schema.optionalKey(metadata(DurationSeconds)),
	explicit: Schema.optionalKey(Schema.NullOr(Schema.Boolean)),
	playlists: Schema.optionalKey(metadata(PlaylistReachSchema)),
	pLine: Schema.optionalKey(Schema.NullOr(Schema.String)),
	producers: Schema.optionalKey(Schema.Array(Schema.String)),
	sound: Schema.optionalKey(metadata(SoundSchema)),
	totalTracks: Schema.optionalKey(metadata(count)),
	isrc: Schema.NullOr(Schema.String),
	itemType: ItemTypeSchema,
	label: Schema.NullOr(Schema.String),
	links: Schema.Array(Schema.Struct({ service: Schema.String, url: Schema.String })),
	name: Schema.NullOr(Schema.String),
	releaseDate: metadata(Schema.String),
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
