import * as Cache from "effect/Cache";
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { FetchHttpClient } from "effect/http";
import { fetchArtist, fetchRelease, LookupResultSchema } from "./api";
import { getStored, setStored } from "./browser-sdk.adapter";
import { HistoryStore } from "./storage";
import { type LookupTarget, targetKey } from "./target";

const SESSION_CACHE_MS = 60 * 60 * 1000;
const CachedResultSchema = Schema.Struct({
	at: Schema.Number,
	result: LookupResultSchema,
});
export class BackgroundLookup extends Context.Service<BackgroundLookup>()(
	"@dynamoi/chrome-extension/lib/background-service/BackgroundLookup",
	{
		make: Effect.gen(function* () {
			const history = yield* HistoryStore;
			const lookups = yield* Cache.make({
				capacity: Number.POSITIVE_INFINITY,
				timeToLive: 0,
				lookup: (target: LookupTarget) =>
					Effect.gen(function* () {
						const key = `lookup:${targetKey(target)}`;
						const stored = yield* getStored("session", key);
						const cached = Schema.decodeUnknownOption(CachedResultSchema)(
							stored[key],
						);
						const now = yield* Clock.currentTimeMillis;
						if (
							Option.isSome(cached) &&
							now - cached.value.at < SESSION_CACHE_MS &&
							(cached.value.result.status === "found" ||
								cached.value.result.status === "not_found")
						)
							return cached.value.result;
						const result = yield* fetchRelease(target);
						if (result.status === "found" || result.status === "not_found")
							yield* setStored("session", {
								[key]: { at: yield* Clock.currentTimeMillis, result },
							});
						if (result.status === "found")
							yield* history.remember(target, result.release);
						return result;
					}),
			});
			return {
				lookup: (target: LookupTarget) => Cache.get(lookups, target),
				artist: fetchArtist,
			};
		}),
	},
) {
	static readonly layer = Layer.effect(this, this.make).pipe(
		Layer.provideMerge(Layer.merge(HistoryStore.layer, FetchHttpClient.layer)),
	);
}
