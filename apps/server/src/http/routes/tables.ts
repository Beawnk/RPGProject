import { Hono } from "hono";
import { createTableSchema, uuidSchema } from "@rpg/core";
import type { AppEnv } from "../app";
import { errorResponse, readJson, respond } from "../errors";

export const tables = new Hono<AppEnv>();

/**
 * Behind the /api device gate (src/index.ts).
 * reserve (idempotent per clientCmdId) → room init (idempotent) → "my tables" index.
 */
tables.post("/", async (c) => {
	const parsed = createTableSchema.safeParse(await readJson(c));
	if (!parsed.success) return errorResponse(c, "invalid_input");

	const { deviceId, displayName } = c.var.device;
	const now = Date.now();
	const directory = c.env.DIRECTORY.getByName("directory");

	const reserved = await directory.reserveTable(deviceId, parsed.data.clientCmdId);
	if (!reserved.ok) return errorResponse(c, reserved.error);
	const { tableId } = reserved.value;

	const room = c.env.TABLE_ROOM.getByName(tableId);
	const initialized = await room.init({
		tableId,
		name: parsed.data.name,
		gmDeviceId: deviceId,
		gmDisplayName: displayName,
		now,
	});
	if (!initialized.ok) return errorResponse(c, initialized.error);

	const membership = await directory.upsertMembership(
		deviceId,
		tableId,
		parsed.data.name,
		"gm",
		now,
	);
	if (!membership.ok) return errorResponse(c, membership.error);

	return c.json({ tableId }, 201);
});

/** D-11: whole feed, no paging. T-01-05: non-UUID ids never reach getByName. */
tables.get("/:tableId/snapshot", async (c) => {
	const tableId = uuidSchema.safeParse(c.req.param("tableId"));
	if (!tableId.success) return errorResponse(c, "table_not_found");

	const room = c.env.TABLE_ROOM.getByName(tableId.data);
	return respond(c, await room.snapshot(c.var.device.deviceId));
});
