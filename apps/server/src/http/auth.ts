import { createMiddleware } from "hono/factory";
import type { AppEnv } from "./app";
import { errorResponse } from "./errors";
import { hashToken } from "./tokens";

/** T-01-01: Bearer token → SHA-256 → Directory lookup. Anything else is 401 unauthorized. */
export const requireDevice = createMiddleware<AppEnv>(async (c, next) => {
	const header = c.req.header("Authorization") ?? "";
	const match = /^Bearer ([A-Za-z0-9_-]{16,128})$/.exec(header);
	if (!match) return errorResponse(c, "unauthorized");

	const directory = c.env.DIRECTORY.getByName("directory");
	const result = await directory.deviceByTokenHash(await hashToken(match[1]!));
	if (!result.ok) return errorResponse(c, "unauthorized");

	c.set("device", result.value);
	await next();
});
