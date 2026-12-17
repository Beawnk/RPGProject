import { Hono } from "hono";
import type { AppEnv } from "../app";
import { respond } from "../errors";

export const me = new Hono<AppEnv>();

/**
 * D-06: every table of the authenticated device (GM in one, player in another). Behind the /api
 * device gate (src/index.ts); T-08-01: the device id comes only from the Bearer token.
 */
me.get("/tables", async (c) => {
	const directory = c.env.DIRECTORY.getByName("directory");
	return respond(c, await directory.listTables(c.var.device.deviceId));
});
