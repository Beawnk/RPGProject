import { Hono, type Context } from "hono";
import {
	chapterNumberSchema,
	openChapterSchema,
	pageQuerySchema,
	renameChapterSchema,
	uuidSchema,
} from "@rpg/core";
import type { AppEnv } from "../app";
import { errorResponse, readJson, respond } from "../errors";
import { limitReadsByDevice, limitWritesByDevice } from "../ratelimit";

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

/**
 * FEED-06, Phase 2 D-13: one window of any chapter, for every member, filtered for the caller's
 * seat like every read. Without a query its last rows, with `?from=start` its first ones, with
 * `?before=` or `?after=` a seq the ones next to it. 404 not_found for a number the table does not
 * have; 400 for two of them together or a value that is not a seq (T-02-08-03).
 */
chapters.get("/:tableId/chapters/:number/events", limitReadsByDevice, async (c) => {
	const tableId = uuidSchema.safeParse(c.req.param("tableId"));
	if (!tableId.success) return errorResponse(c, "table_not_found");
	const number = chapterNumberSchema.safeParse(c.req.param("number"));
	if (!number.success) return errorResponse(c, "not_found");
	const query = pageQuerySchema.safeParse(c.req.query());
	if (!query.success) return errorResponse(c, "invalid_input");

	const room = c.env.TABLE_ROOM.getByName(tableId.data);
	return respond(c, await room.chapterPage(c.var.device.deviceId, number.data, query.data));
});

/**
 * Phase 2 D-14, D-35: the GM changes the title of any chapter ("" takes it away). 200
 * `{ chapters }`; 403 for a player, 404 not_found for a number the table does not have.
 */
chapters.patch("/:tableId/chapters/:number", limitWritesByDevice, async (c) => {
	const tableId = uuidSchema.safeParse(c.req.param("tableId"));
	if (!tableId.success) return errorResponse(c, "table_not_found");
	const number = chapterNumberSchema.safeParse(c.req.param("number"));
	if (!number.success) return errorResponse(c, "not_found");
	const parsed = renameChapterSchema.safeParse(await readJson(c));
	if (!parsed.success) return errorResponse(c, "invalid_input");

	const room = c.env.TABLE_ROOM.getByName(tableId.data);
	return respond(c, await room.renameChapter(c.var.device.deviceId, number.data, parsed.data));
});

/**
 * Phase 2 D-15, D-16, D-19: the GM closes a chapter, or reopens the last closed one. 200
 * `{ chapters }`, also when there was nothing to change; 403 for a player, 404 not_found for a
 * number the table does not have, 409 chapter_not_reopenable for an older chapter.
 */
chapters.post("/:tableId/chapters/:number/close", limitWritesByDevice, (c) =>
	changeChapter(c, "closeChapter"),
);
chapters.post("/:tableId/chapters/:number/reopen", limitWritesByDevice, (c) =>
	changeChapter(c, "reopenChapter"),
);

async function changeChapter(
	c: Context<AppEnv>,
	command: "closeChapter" | "reopenChapter",
): Promise<Response> {
	const tableId = uuidSchema.safeParse(c.req.param("tableId"));
	if (!tableId.success) return errorResponse(c, "table_not_found");
	const number = chapterNumberSchema.safeParse(c.req.param("number"));
	if (!number.success) return errorResponse(c, "not_found");

	const room = c.env.TABLE_ROOM.getByName(tableId.data);
	return respond(c, await room[command](c.var.device.deviceId, number.data, Date.now()));
}
