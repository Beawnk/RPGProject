import { Hono } from "hono";
import { uuidSchema, type ActiveInvite, type Result } from "@rpg/core";
import type { AppEnv } from "../app";
import { errorResponse, respond } from "../errors";
import { limitWritesByDevice } from "../ratelimit";

/**
 * ACCS-05, Phase 2 D-20 to D-22: the GM's code that gives one player seat back. Mounted beside the
 * table routes, behind the /api device gate. The room decides everything (T-02-13-04): the caller
 * is the GM (403 otherwise) and the seat is an active player's of this table (403 for the GM seat,
 * 404 for one that is not there or is inactive). Whoever redeems the code goes through
 * POST /api/invites/:code/join, the same as an invite.
 */
export const recovery = new Hono<AppEnv>();

const PATH = "/:tableId/seats/:seatId/recovery";

/** D3: the active code of the seat, or none. */
recovery.get(PATH, async (c) => {
	const tableId = uuidSchema.safeParse(c.req.param("tableId"));
	if (!tableId.success) return errorResponse(c, "table_not_found");
	const seatId = uuidSchema.safeParse(c.req.param("seatId"));
	if (!seatId.success) return errorResponse(c, "not_found");

	const room = c.env.TABLE_ROOM.getByName(tableId.data);
	return respond(c, await room.recoveryState(c.var.device.deviceId, seatId.data, Date.now()));
});

/**
 * A new 24-hour code that replaces the active one of this seat. Like POST /invite: the room checks
 * first (read-only), so a refused call never writes to the Directory, and a code the room refused
 * is released.
 */
recovery.post(PATH, limitWritesByDevice, async (c) => {
	const tableId = uuidSchema.safeParse(c.req.param("tableId"));
	if (!tableId.success) return errorResponse(c, "table_not_found");
	const seatId = uuidSchema.safeParse(c.req.param("seatId"));
	if (!seatId.success) return errorResponse(c, "not_found");

	const { deviceId } = c.var.device;
	const room = c.env.TABLE_ROOM.getByName(tableId.data);
	const allowed = await room.canRecoverSeat(deviceId, seatId.data);
	if (!allowed.ok) return errorResponse(c, allowed.error);

	const now = Date.now();
	const directory = c.env.DIRECTORY.getByName("directory");
	const allocated = await directory.allocateInviteCode(tableId.data, now);
	if (!allocated.ok) return errorResponse(c, allocated.error);

	let created: Result<ActiveInvite> | undefined;
	try {
		created = await room.setRecovery(deviceId, seatId.data, allocated.value.code, now);
	} finally {
		if (!created?.ok) await directory.releaseInviteCode(allocated.value.code);
	}
	if (!created.ok) return errorResponse(c, created.error);
	return c.json(created.value, 201);
});

/** The GM cancels the active code of the seat; whoever sits there stays (idempotent). */
recovery.delete(PATH, limitWritesByDevice, async (c) => {
	const tableId = uuidSchema.safeParse(c.req.param("tableId"));
	if (!tableId.success) return errorResponse(c, "table_not_found");
	const seatId = uuidSchema.safeParse(c.req.param("seatId"));
	if (!seatId.success) return errorResponse(c, "not_found");

	const room = c.env.TABLE_ROOM.getByName(tableId.data);
	return respond(c, await room.revokeRecovery(c.var.device.deviceId, seatId.data, Date.now()));
});
