import { Hono } from "hono";
import { inviteCodeSchema } from "@rpg/core";
import type { AppEnv } from "../app";
import { errorResponse, respond } from "../errors";
import { limitByIp } from "../ratelimit";

export const invites = new Hono<AppEnv>();

/**
 * S2 preview, public by design (listed in isPublic in src/index.ts) and rate-limited. ACCS-02 /
 * T-04-01: answers only tableName, gmName, status and expiresAt.
 */
invites.get("/:code/preview", limitByIp, async (c) => {
	const code = inviteCodeSchema.safeParse(c.req.param("code"));
	if (!code.success) return errorResponse(c, "invite_not_found");

	const directory = c.env.DIRECTORY.getByName("directory");
	const target = await directory.tableForCode(code.data);
	if (!target.ok) return errorResponse(c, target.error);

	const room = c.env.TABLE_ROOM.getByName(target.value.tableId);
	return respond(c, await room.preview(code.data, Date.now()));
});

/**
 * ACCS-03, D-16: join a table with a code (Bearer device, rate-limited). The room decides (seat + event in one
 * transaction), then the "my tables" index is upserted; both steps are idempotent, so a retry
 * repairs a half-done join (T-04-06).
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
	const joined = await room.join(deviceId, displayName, code.data, now);
	if (!joined.ok) return errorResponse(c, joined.error);

	const membership = await directory.upsertMembership(
		deviceId,
		tableId,
		joined.value.tableName,
		joined.value.role,
		now,
	);
	if (!membership.ok) return errorResponse(c, membership.error);

	return c.json({ tableId, alreadyMember: joined.value.alreadyMember }, 200);
});
