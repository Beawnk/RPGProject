import { Hono } from "hono";
import { corsMiddleware } from "./cors";

export type AppEnv = {
	Bindings: Env;
	Variables: { device: { deviceId: string; displayName: string } };
};

export function createApp() {
	const app = new Hono<AppEnv>();

	// First middleware: preflights are answered here, before the auth gate in index.ts.
	app.use("/api/*", corsMiddleware);

	// PLAT-06 / T-01-06: no stack trace, message or request data ever leaves the API (or the logs).
	app.onError((_err, c) => c.json({ error: "internal" }, 500));
	app.notFound((c) => c.json({ error: "table_not_found" }, 404));

	return app;
}
