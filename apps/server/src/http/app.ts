import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { routePath } from "hono/route";
import { corsMiddleware } from "./cors";
import { errorResponse } from "./errors";

export type AppEnv = {
	Bindings: Env;
	Variables: { device: { deviceId: string; displayName: string } };
};

/** WR-03: the largest request body the API accepts (64 KiB). */
export const MAX_BODY_BYTES = 64 * 1024;

/**
 * WR-05: what onError logs. `route` is the matched pattern ("/api/tables/:tableId/snapshot"),
 * never the concrete path, so no table id or invite code reaches the logs.
 */
export function errorFingerprint(err: unknown, method: string, route: string) {
	return { at: "onError", method, route, name: err instanceof Error ? err.name : "unknown" };
}

/** The pattern of the last matched route (the handler's), or "?" when none matched. */
function matchedPattern(c: Context): string {
	try {
		return routePath(c, -1) || "?";
	} catch {
		return "?";
	}
}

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
	// WR-05: the logs still get a fingerprint (route pattern, method, error class), so a 500 in
	// `wrangler tail` has a cause. Never the message, stack, ids, body or headers.
	app.onError((err, c) => {
		console.error(JSON.stringify(errorFingerprint(err, c.req.method, matchedPattern(c))));
		return c.json({ error: "internal" }, 500);
	});
	// IN-04: an unknown /api path is not a missing table.
	app.notFound((c) => c.json({ error: "not_found" }, 404));

	return app;
}
