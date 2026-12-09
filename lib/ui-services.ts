import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import { Command, UiSchema } from "effect/ui";
import { ArtistResultSchema, LookupResultSchema } from "./api";
import {
	containsSiteAccess,
	readActiveTabs,
	requestSiteAccess,
	writeClipboard,
	sendRuntimeMessage,
} from "./browser-sdk.adapter";
import { lookup, lookupArtist, readShortcut } from "./messages";
import {
	clearHistory,
	finishRatingPrompt,
	HistorySchema,
	RatingStateSchema,
	readHistory,
	readRating,
} from "./storage";
import { ItemTypeSchema, LookupTargetSchema, targetFromSpotifyPath } from "./target";

const LookupEvent = UiSchema.TaggedEnum({
	Snapshot: { state: LookupResultSchema, rating: RatingStateSchema },
	Artist: { artist: ArtistResultSchema },
});
export class LookupRelease extends Command.Service<LookupRelease>()("extension/LookupRelease", {
	args: Schema.Struct({ target: Schema.NullOr(LookupTargetSchema) }),
	success: LookupEvent,
	stream: true,
	mode: "switch",
}) {
	static readonly layer = this.toLayer(({ target }) =>
		target === null
			? Stream.empty
			: Stream.unwrap(
					Effect.all([lookup(target), readRating()], { concurrency: 2 }).pipe(
						Effect.map(([state, rating]) => {
							const key = state.status === "found" ? state.release.artistKey : null;
							return Stream.concat(
								Stream.succeed(LookupEvent.Snapshot({ state, rating })),
								key
									? Stream.fromEffect(
											lookupArtist(key).pipe(
												Effect.map((artist) => LookupEvent.Artist({ artist })),
											),
										)
									: Stream.empty,
							);
						}),
					),
				),
	);
}
export class ReadHistory extends Command.Service<ReadHistory>()("extension/ReadHistory", {
	args: Schema.Struct({ clear: Schema.Boolean }),
	success: HistorySchema,
	mode: "switch",
}) {
	static readonly layer = this.toLayer(({ clear }) =>
		Effect.gen(function* () {
			if (clear) yield* clearHistory();
			return yield* readHistory();
		}),
	);
}
export class FinishRating extends Command.Service<FinishRating>()("extension/FinishRating", {}) {
	static readonly layer = this.toLayer(() => finishRatingPrompt());
}
export class ReadShortcut extends Command.Service<ReadShortcut>()("extension/ReadShortcut", {
	success: Schema.String,
}) {
	static readonly layer = this.toLayer(() => readShortcut());
}
export class ReadActiveTarget extends Command.Service<ReadActiveTarget>()(
	"extension/ReadActiveTarget",
	{ success: Schema.NullOr(LookupTargetSchema) },
) {
	static readonly layer = this.toLayer(() =>
		readActiveTabs().pipe(
			Effect.map((tabs) => {
				try {
					const url = new URL(tabs[0]?.url ?? "");
					return url.hostname === "open.spotify.com" ? targetFromSpotifyPath(url.pathname) : null;
				} catch {
					return null;
				}
			}),
			Effect.orElseSucceed(() => null),
		),
	);
}
export class ReadAccess extends Command.Service<ReadAccess>()("extension/ReadAccess", {
	success: Schema.Boolean,
	mode: "switch",
}) {
	static readonly layer = this.toLayer(() =>
		containsSiteAccess().pipe(Effect.orElseSucceed(() => false)),
	);
}
export class RequestAccess extends Command.Service<RequestAccess>()("extension/RequestAccess", {
	success: Schema.Boolean,
	mode: "switch",
}) {
	static readonly layer = this.toLayer(() =>
		requestSiteAccess().pipe(Effect.orElseSucceed(() => false)),
	);
}
const CopyEvent = UiSchema.TaggedEnum({ Copied: { ok: Schema.Boolean }, Reset: {} });
export class CopyValue extends Command.Service<CopyValue>()("extension/CopyValue", {
	args: Schema.Struct({ text: Schema.String }),
	success: CopyEvent,
	stream: true,
	mode: "switch",
}) {
	static readonly layer = this.toLayer(({ text }) =>
		Stream.concat(
			Stream.fromEffect(
				writeClipboard(text).pipe(
					Effect.as(true),
					Effect.orElseSucceed(() => false),
					Effect.map((ok) => CopyEvent.Copied({ ok })),
				),
			),
			Stream.fromEffect(Effect.sleep(1600).pipe(Effect.as(CopyEvent.Reset()))),
		),
	);
}

export class ReportPage extends Command.Service<ReportPage>()("extension/ReportPage", {
	args: Schema.Struct({ itemType: Schema.NullOr(ItemTypeSchema) }),
	mode: "switch",
}) {
	static readonly layer = this.toLayer(({ itemType }) =>
		sendRuntimeMessage({ type: "PAGE", itemType }).pipe(Effect.ignore),
	);
}
