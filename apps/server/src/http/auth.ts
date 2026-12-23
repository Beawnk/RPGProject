import type { Context } from "hono";
import { createMiddleware } from "hono/factory";
import type { DeviceIdentity } from "@rpg/core";
import type { AppEnv } from "./app";
import { errorResponse } from "./errors";
import { hashToken } from "./tokens";

/**
 * T-01-01: Bearer token → SHA-256 → Directory lookup. Null for a missing, malformed or unknown
 * token. A public route may use it to answer a known device better; it never grants anything there.
 */
export async function deviceOf(c: Context<AppEnv>): Promise<DeviceIdentity | null> {
	const header = c.req.header("Authorization") ?? "";
	const match = /^Bearer ([A-Za-z0-9_-]{16,128})$/.exec(header);
	if (!match) return null;

	const directory = c.env.DIRECTORY.getByName("directory");
	const result = await directory.deviceByTokenHash(await hashToken(match[1]!));
	return result.ok ? result.value : null;
}

/** Without a known device the answer is 401 unauthorized. */
export const requireDevice = createMiddleware<AppEnv>(async (c, next) => {
	const device = await deviceOf(c);
	if (!device) return errorResponse(c, "unauthorized");
	c.set("device", device);
	await next();
});
