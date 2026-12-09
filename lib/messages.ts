import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { ArtistResultSchema, LookupResultSchema } from "./api";
import { readBrowserCommands, sendRuntimeMessage } from "./browser-sdk.adapter";
import { ItemTypeSchema, LookupTargetSchema, type LookupTarget } from "./target";

export const ToBackgroundSchema = Schema.Union([
	Schema.Struct({ type: Schema.Literal("ARTIST"), artistKey: Schema.String }),
	Schema.Struct({ type: Schema.Literal("LOOKUP"), target: LookupTargetSchema }),
	Schema.Struct({ type: Schema.Literal("PAGE"), itemType: Schema.NullOr(ItemTypeSchema) }),
	Schema.Struct({
		type: Schema.Literals(["HISTORY_READ", "HISTORY_CLEAR", "RATING_READ", "RATING_FINISH"]),
	}),
]);
export const ToContentSchema = Schema.Struct({ type: Schema.Literal("TOGGLE_CARD") });
export type ToContent = typeof ToContentSchema.Type;
export const lookup = (target: LookupTarget) =>
	sendRuntimeMessage({ target, type: "LOOKUP" }).pipe(
		Effect.flatMap(Schema.decodeUnknownEffect(LookupResultSchema)),
		Effect.orElseSucceed(() => ({ status: "unavailable" }) as const),
	);
export const lookupArtist = (artistKey: string) =>
	sendRuntimeMessage({ artistKey, type: "ARTIST" }).pipe(
		Effect.flatMap(Schema.decodeUnknownEffect(ArtistResultSchema)),
		Effect.orElseSucceed(() => ({ status: "none" }) as const),
	);
export const readShortcut = () =>
	readBrowserCommands().pipe(
		Effect.map(
			(commands) =>
				commands.find((command) => command.name === "toggle-card")?.shortcut || "Alt+Shift+D",
		),
		Effect.orElseSucceed(() => "Alt+Shift+D"),
	);
