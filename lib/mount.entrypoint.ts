import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";

/** Each WXT content context or extension page owns its mounted UI. */
export function mountExtension<E>(program: Effect.Effect<never, E>) {
	const fiber = Effect.runFork(program);
	return () => {
		Effect.runFork(Fiber.interrupt(fiber));
	};
}
