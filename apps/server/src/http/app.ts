import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { corsMiddleware } from "./cors";
import { errorResponse } from "./errors";

export type AppEnv = {
	Bindings: Env;
	Variables: { device: { deviceId: string; displayName: string } };
};

/** WR-03: the largest request body the API accepts (64 KiB). */
export const MAX_BODY_BYTES = 64 * 1024;

export function createApp() {
	const app = new Hono<AppEnv>();

	// First middleware: preflights are answered here, before the auth gate in index.ts.
	app.use("/api/*", corsMiddleware);

	// WR-03: no API body is ever near this size (a full 8,000-character message is far below
	// it); anything bigger is refused before it is parsed or forwarded to a room.
	app.use(
		"/api/*",
		bodyLimit({ maxSize: MAX_BODY_BYTES, onError: (c) => errorResponse(c, "invalid_input") }),
	);

	// PLAT-06 / T-01-06: no stack trace, message or request data ever leaves the API (or the logs).
	app.onError((_err, c) => c.json({ error: "internal" }, 500));
	app.notFound((c) => c.json({ error: "table_not_found" }, 404));

	return app;
}
