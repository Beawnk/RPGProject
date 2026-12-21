import { Hono } from "hono";
import { openChapterSchema, uuidSchema } from "@rpg/core";
import type { AppEnv } from "../app";
import { errorResponse, readJson } from "../errors";
import { limitWritesByDevice } from "../ratelimit";

/** FEED-06: chapter commands of a table. Behind the /api device gate (src/index.ts). */
export const chapters = new Hono<AppEnv>();

/**
 * Phase 2 D-14 to D-16, D-19: the GM opens the next chapter (closing the open one in the same
 * transaction). Zod at the edge, again in the room. Idempotent per clientCmdId. 201
 * `{ number, chapters }`; a player gets 403 forbidden.
 */
chapters.post("/:tableId/chapters", limitWritesByDevice, async (c) => {
	const tableId = uuidSchema.safeParse(c.req.param("tableId"));
	if (!tableId.success) return errorResponse(c, "table_not_found");

	const parsed = openChapterSchema.safeParse(await readJson(c));
	if (!parsed.success) return errorResponse(c, "invalid_input");
	const room = c.env.TABLE_ROOM.getByName(tableId.data);
	const opened = await room.openChapter(c.var.device.deviceId, parsed.data, Date.now());
	if (!opened.ok) return errorResponse(c, opened.error);
	return c.json(opened.value, 201);
});
