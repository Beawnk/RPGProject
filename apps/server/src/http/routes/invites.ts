import { Hono } from "hono";
import { inviteCodeSchema } from "@rpg/core";
import type { AppEnv } from "../app";
import { deviceOf } from "../auth";
import { errorResponse, respond } from "../errors";
import { limitByIp } from "../ratelimit";

export const invites = new Hono<AppEnv>();

/**
 * S2 preview, public by design (listed in isPublic in src/index.ts) and rate-limited. ACCS-02 /
 * T-04-01: answers only the names, status and expiry of codePreviewSchema, for both kinds of code.
 * ACCS-05: a known device also reads which seat of its own a recovery would replace; without a
 * token, or with one nobody knows, the answer is the same minus that.
 */
invites.get("/:code/preview", limitByIp, async (c) => {
	const code = inviteCodeSchema.safeParse(c.req.param("code"));
	if (!code.success) return errorResponse(c, "invite_not_found");

	const directory = c.env.DIRECTORY.getByName("directory");
	const target = await directory.tableForCode(code.data);
	if (!target.ok) return errorResponse(c, target.error);

	const room = c.env.TABLE_ROOM.getByName(target.value.tableId);
	const device = await deviceOf(c);
	return respond(c, await room.preview(code.data, Date.now(), device?.deviceId ?? null));
});

/**
 * ACCS-03, D-16, and ACCS-05, Phase 2 D-21: join a table, or get a seat back, with a code (Bearer
 * device, rate-limited). The room decides which one it is (seat + event in one transaction), then
 * the "my tables" index is written; both steps are idempotent, so a retry repairs a half-done one
 * (T-04-06). The answer never says which device lost the seat (T-02-13-06).
 */
invites.post("/:code/join", limitByIp, async (c) => {
	const code = inviteCodeSchema.safeParse(c.req.param("code"));
	if (!code.success) return errorResponse(c, "invite_not_found");

	const { deviceId, displayName } = c.var.device;
	const now = Date.now();
	const directory = c.env.DIRECTORY.getByName("directory");
	const target = await directory.tableForCode(code.data);
	if (!target.ok) return errorResponse(c, target.error);
	const { tableId } = target.value;

	const room = c.env.TABLE_ROOM.getByName(tableId);
	const joined = await room.redeemCode(deviceId, displayName, code.data, now);
	if (!joined.ok) return errorResponse(c, joined.error);

	const membership = await directory.moveMembership(
		joined.value.movedFromDeviceId,
		deviceId,
		tableId,
		joined.value.tableName,
		joined.value.role,
		now,
	);
	if (!membership.ok) return errorResponse(c, membership.error);

	return c.json({ tableId, alreadyMember: joined.value.alreadyMember }, 200);
});
