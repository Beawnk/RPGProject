import { Hono } from "hono";
import { createDeviceSchema, renameDeviceSchema } from "@rpg/core";
import type { AppEnv } from "../app";
import { errorResponse, readJson } from "../errors";
import { limitByIp, limitWritesByDevice } from "../ratelimit";
import { hashToken, newDeviceToken } from "../tokens";

export const devices = new Hono<AppEnv>();

/** ACCS-03: a device is created from a display name only (no email, no password). Rate-limited. */
devices.post("/", limitByIp, async (c) => {
	const parsed = createDeviceSchema.safeParse(await readJson(c));
	if (!parsed.success) return errorResponse(c, "invalid_input");

	const token = newDeviceToken();
	const deviceId = crypto.randomUUID();
	const directory = c.env.DIRECTORY.getByName("directory");
	const result = await directory.insertDevice(
		deviceId,
		await hashToken(token),
		parsed.data.displayName,
		Date.now(),
	);
	if (!result.ok) return errorResponse(c, result.error);
	return c.json({ ...result.value, token }, 201);
});

/** Requires a device token (checked by the /api gate in src/index.ts). */
devices.get("/me", (c) => c.json(c.var.device, 200));

/**
 * D-04: renames the device (behind the /api device gate), then its seat in every table it
 * belongs to, one room at a time. A room that fails does not block the others: its seat
 * keeps the old name until the next rename.
 */
devices.patch("/me", limitWritesByDevice, async (c) => {
	const parsed = renameDeviceSchema.safeParse(await readJson(c));
	if (!parsed.success) return errorResponse(c, "invalid_input");

	const { deviceId } = c.var.device;
	const { displayName } = parsed.data;
	const directory = c.env.DIRECTORY.getByName("directory");
	const renamed = await directory.renameDevice(deviceId, displayName);
	if (!renamed.ok) return errorResponse(c, renamed.error);

	for (const tableId of renamed.value.tableIds) {
		try {
			await c.env.TABLE_ROOM.getByName(tableId).renameSeat(deviceId, displayName);
		} catch {
			// Best effort per room (see above).
		}
	}
	return c.json({ deviceId, displayName }, 200);
});
