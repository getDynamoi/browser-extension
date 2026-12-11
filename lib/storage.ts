import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as Semaphore from "effect/Semaphore";
import type { Release } from "./api";
import {
	getStored,
	setStored,
	removeStored,
	sendRuntimeMessage,
} from "./browser-sdk.adapter";
import { LookupTargetSchema, type LookupTarget, targetKey } from "./target";

const HistoryEntrySchema = Schema.Struct({
	artists: Schema.Array(Schema.String),
	code: Schema.NullOr(Schema.String),
	name: Schema.NullOr(Schema.String),
	target: LookupTargetSchema,
});
export type HistoryEntry = typeof HistoryEntrySchema.Type;
export const HistorySchema = Schema.Array(HistoryEntrySchema);
export const RatingStateSchema = Schema.Struct({
	done: Schema.Boolean,
	lookups: Schema.Number,
});
export type RatingState = typeof RatingStateSchema.Type;
const HISTORY_KEY = "history",
	HISTORY_LIMIT = 20,
	RATING_KEY = "rating";
export const RATING_AFTER_LOOKUPS = 5;
export const STORE_REVIEW_URL =
	"https://chromewebstore.google.com/detail/dynamoi/abagmakkbloofbpnbldkaolinegeklhf/reviews";
const emptyRating = (): RatingState => ({ done: false, lookups: 0 });
const storedHistory = () =>
	getStored("local", HISTORY_KEY).pipe(
		Effect.map((value) =>
			Option.getOrElse(
				Schema.decodeUnknownOption(HistorySchema)(value[HISTORY_KEY]),
				() => [],
			),
		),
	);
const storedRating = () =>
	getStored("local", RATING_KEY).pipe(
		Effect.map((value) =>
			Option.getOrElse(
				Schema.decodeUnknownOption(RatingStateSchema)(value[RATING_KEY]),
				emptyRating,
			),
		),
	);

/** One background-owned semaphore serializes every history/rating read-modify-write. */
export class HistoryStore extends Context.Service<HistoryStore>()(
	"@dynamoi/chrome-extension/lib/storage/HistoryStore",
	{
		make: Effect.gen(function* () {
			const writes = yield* Semaphore.make(1);
			return {
				readHistory: writes.withPermit(storedHistory()),
				readRating: writes.withPermit(storedRating()),
				clearHistory: writes.withPermit(removeStored(HISTORY_KEY)),
				finishRating: writes.withPermit(
					Effect.gen(function* () {
						const rating = yield* storedRating();
						yield* setStored("local", {
							[RATING_KEY]: { ...rating, done: true },
						});
					}),
				),
				remember: (target: LookupTarget, release: Release) =>
					writes.withPermit(
						Effect.gen(function* () {
							const entry: HistoryEntry = {
								artists: release.artists,
								code: release.upc ?? release.isrc,
								name: release.name,
								target,
							};
							const key = targetKey(target);
							const history = (yield* storedHistory()).filter(
								(item) =>
									targetKey(item.target) !== key &&
									!(entry.code && item.code === entry.code),
							);
							const rating = yield* storedRating();
							yield* setStored("local", {
								[HISTORY_KEY]: [entry, ...history].slice(0, HISTORY_LIMIT),
								[RATING_KEY]: { ...rating, lookups: rating.lookups + 1 },
							});
						}),
					),
			};
		}),
	},
) {
	static readonly layer = Layer.effect(this, this.make);
}

/** UI contexts ask the background owner so clears and rating writes cannot race a lookup. */
export const readHistory = () =>
	sendRuntimeMessage({ type: "HISTORY_READ" }).pipe(
		Effect.flatMap(Schema.decodeUnknownEffect(HistorySchema)),
		Effect.orElseSucceed(() => []),
	);
export const clearHistory = () =>
	sendRuntimeMessage({ type: "HISTORY_CLEAR" }).pipe(Effect.ignore);
export const readRating = () =>
	sendRuntimeMessage({ type: "RATING_READ" }).pipe(
		Effect.flatMap(Schema.decodeUnknownEffect(RatingStateSchema)),
		Effect.orElseSucceed(emptyRating),
	);
export const finishRatingPrompt = () =>
	sendRuntimeMessage({ type: "RATING_FINISH" }).pipe(Effect.ignore);
