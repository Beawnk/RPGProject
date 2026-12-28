import { Hono } from "hono";
import {
	createTableSchema,
	editMessageSchema,
	postMessageSchema,
	readCursorSchema,
	seqQuerySchema,
	uuidSchema,
	type ActiveInvite,
	type Result,
} from "@rpg/core";
import type { AppEnv } from "../app";
import { errorResponse, readJson, respond } from "../errors";
import {
	limitByDevice,
	limitCursorsByDevice,
	limitReadsByDevice,
	limitSocketsByIp,
	limitWritesByDevice,
} from "../ratelimit";

export const tables = new Hono<AppEnv>();

/**
 * Behind the /api device gate (src/index.ts).
 * reserve (idempotent per clientCmdId) → room init (idempotent) → "my tables" index.
 */
tables.post("/", limitWritesByDevice, async (c) => {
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

	// WR-04: the room's name (the first one on a retried create), never the retry's.
	const membership = await directory.upsertMembership(
		deviceId,
		tableId,
		initialized.value.name,
		"gm",
		now,
	);
	if (!membership.ok) return errorResponse(c, membership.error);

	return c.json({ tableId }, 201);
});

/**
 * Phase 2 D-13: the end of the current chapter and of the Conversa, filtered for the caller's
 * seat. T-01-05: non-UUID ids never reach getByName.
 */
tables.get("/:tableId/snapshot", limitReadsByDevice, async (c) => {
	const tableId = uuidSchema.safeParse(c.req.param("tableId"));
	if (!tableId.success) return errorResponse(c, "table_not_found");

	const room = c.env.TABLE_ROOM.getByName(tableId.data);
	return respond(c, await room.snapshot(c.var.device.deviceId));
});

/**
 * FEED-08, Phase 2 D-27: one page of what the caller's seat missed after the seq in `after`,
 * filtered like every read. T-02-05-05: a value that is not a seq never reaches the room.
 */
tables.get("/:tableId/events", limitReadsByDevice, async (c) => {
	const tableId = uuidSchema.safeParse(c.req.param("tableId"));
	if (!tableId.success) return errorResponse(c, "table_not_found");
	const after = seqQuerySchema.safeParse(c.req.query("after"));
	if (!after.success) return errorResponse(c, "invalid_input");

	const room = c.env.TABLE_ROOM.getByName(tableId.data);
	return respond(c, await room.catchUp(c.var.device.deviceId, after.data));
});

/**
 * FEED-03, Phase 2 D-13: the messages of the Conversa right before the seq in `before`, for every
 * member, filtered for the caller's seat. Without a seq there is nothing to read here (400): the
 * end of the Conversa is in the snapshot.
 */
tables.get("/:tableId/conversation/events", limitReadsByDevice, async (c) => {
	const tableId = uuidSchema.safeParse(c.req.param("tableId"));
	if (!tableId.success) return errorResponse(c, "table_not_found");
	const before = seqQuerySchema.safeParse(c.req.query("before"));
	if (!before.success) return errorResponse(c, "invalid_input");

	const room = c.env.TABLE_ROOM.getByName(tableId.data);
	return respond(c, await room.conversationPage(c.var.device.deviceId, { before: before.data }));
});

/** D1: the GM reads the table's invite state (players get 403 forbidden). */
tables.get("/:tableId/invite", async (c) => {
	const tableId = uuidSchema.safeParse(c.req.param("tableId"));
	if (!tableId.success) return errorResponse(c, "table_not_found");

	const room = c.env.TABLE_ROOM.getByName(tableId.data);
	return respond(c, await room.getInvite(c.var.device.deviceId, Date.now()));
});

/**
 * D-18, D-19: a new 7-day code that replaces the active one. WR-02: the room checks the GM
 * first (read-only), so a refused call never writes to the Directory. Then the Directory
 * reserves the code (unique across tables); if the room refuses it or the call throws, the
 * unused code is released.
 */
tables.post("/:tableId/invite", limitWritesByDevice, async (c) => {
	const tableId = uuidSchema.safeParse(c.req.param("tableId"));
	if (!tableId.success) return errorResponse(c, "table_not_found");

	const { deviceId } = c.var.device;
	const room = c.env.TABLE_ROOM.getByName(tableId.data);
	const allowed = await room.canManageInvites(deviceId);
	if (!allowed.ok) return errorResponse(c, allowed.error);

	const now = Date.now();
	const directory = c.env.DIRECTORY.getByName("directory");
	const allocated = await directory.allocateInviteCode(tableId.data, now);
	if (!allocated.ok) return errorResponse(c, allocated.error);

	let invite: Result<ActiveInvite> | undefined;
	try {
		invite = await room.setInvite(deviceId, allocated.value.code, now);
	} finally {
		if (!invite?.ok) await directory.releaseInviteCode(allocated.value.code);
	}
	if (!invite.ok) return errorResponse(c, invite.error);
	return c.json(invite.value, 201);
});

/** D-18: the GM cancels the active invite; already seated players stay (idempotent). */
tables.delete("/:tableId/invite", limitWritesByDevice, async (c) => {
	const tableId = uuidSchema.safeParse(c.req.param("tableId"));
	if (!tableId.success) return errorResponse(c, "table_not_found");

	const room = c.env.TABLE_ROOM.getByName(tableId.data);
	return respond(c, await room.revokeInvite(c.var.device.deviceId, Date.now()));
});

/**
 * FEED-01 to FEED-04, FEED-10: posts one message, in the story (narration blocks for the GM, action
 * and speech ones for a player) or in the Conversa. Idempotent per clientCmdId.
 */
tables.post("/:tableId/messages", limitByDevice, async (c) => {
	const tableId = uuidSchema.safeParse(c.req.param("tableId"));
	if (!tableId.success) return errorResponse(c, "table_not_found");

	// WR-03: Zod at the edge, so only a typed, bounded message crosses the RPC to the room
	// (the room checks it again as defense in depth).
	const parsed = postMessageSchema.safeParse(await readJson(c));
	if (!parsed.success) return errorResponse(c, "invalid_input");
	const room = c.env.TABLE_ROOM.getByName(tableId.data);
	const posted = await room.postMessage(c.var.device.deviceId, parsed.data, Date.now());
	if (!posted.ok) return errorResponse(c, posted.error);
	return c.json({ event: posted.value }, 201);
});

/**
 * FEED-05, Phase 2 D-12: the author's new texts for a message, one per text block. 201 with the
 * stored edit; the same budget as posting (T-02-10-05). 404 not_found for a message that is not
 * there or that this seat cannot see, 403 not_author, 409 chapter_closed. Idempotent per
 * clientCmdId.
 */
tables.post("/:tableId/messages/:seq/edits", limitByDevice, async (c) => {
	const tableId = uuidSchema.safeParse(c.req.param("tableId"));
	if (!tableId.success) return errorResponse(c, "table_not_found");
	const seq = seqQuerySchema.safeParse(c.req.param("seq"));
	if (!seq.success) return errorResponse(c, "not_found");

	const parsed = editMessageSchema.safeParse(await readJson(c));
	if (!parsed.success) return errorResponse(c, "invalid_input");
	const room = c.env.TABLE_ROOM.getByName(tableId.data);
	const edited = await room.editMessage(c.var.device.deviceId, seq.data, parsed.data, Date.now());
	if (!edited.ok) return errorResponse(c, edited.error);
	return c.json({ event: edited.value }, 201);
});

/**
 * FEED-05, Phase 2 D-10: every text a message had, for whoever received it. 404 not_found, always
 * the same, for a seq that is not there, that this seat cannot see or that is not a message
 * (T-02-11-02).
 */
tables.get("/:tableId/messages/:seq/versions", limitReadsByDevice, async (c) => {
	const tableId = uuidSchema.safeParse(c.req.param("tableId"));
	if (!tableId.success) return errorResponse(c, "table_not_found");
	const seq = seqQuerySchema.safeParse(c.req.param("seq"));
	if (!seq.success) return errorResponse(c, "not_found");

	const room = c.env.TABLE_ROOM.getByName(tableId.data);
	return respond(c, await room.versions(c.var.device.deviceId, seq.data));
});

/**
 * FEED-03, Phase 2 D-29: how far this seat has read the Conversa. POST, not PUT: the installed app
 * is cross-origin and cors.ts does not allow PUT. Answers the stored cursor, to this seat only.
 */
tables.post("/:tableId/read-cursor", limitCursorsByDevice, async (c) => {
	const tableId = uuidSchema.safeParse(c.req.param("tableId"));
	if (!tableId.success) return errorResponse(c, "table_not_found");

	const parsed = readCursorSchema.safeParse(await readJson(c));
	if (!parsed.success) return errorResponse(c, "invalid_input");
	const room = c.env.TABLE_ROOM.getByName(tableId.data);
	return respond(c, await room.markRead(c.var.device.deviceId, parsed.data));
});

/** T-06-02: a single-use, 60-second ticket for this table's WebSocket (members only). */
tables.post("/:tableId/ws-ticket", limitWritesByDevice, async (c) => {
	const tableId = uuidSchema.safeParse(c.req.param("tableId"));
	if (!tableId.success) return errorResponse(c, "table_not_found");

	const room = c.env.TABLE_ROOM.getByName(tableId.data);
	return respond(c, await room.issueTicket(c.var.device.deviceId, Date.now()));
});

/**
 * FEED-07: the live connection. Public in the /api gate (browsers cannot send a Bearer header
 * on a WebSocket); the room checks the ticket. The upgrade request is forwarded with fetch,
 * because RPC cannot carry it. Rate-limited per IP, and an unknown id writes nothing (CR-01).
 */
tables.get("/:tableId/ws", limitSocketsByIp, async (c) => {
	const tableId = uuidSchema.safeParse(c.req.param("tableId"));
	if (!tableId.success) return errorResponse(c, "table_not_found");
	if (c.req.header("Upgrade")?.toLowerCase() !== "websocket") {
		return c.json({ error: "invalid_input" }, 426);
	}
	return c.env.TABLE_ROOM.getByName(tableId.data).fetch(c.req.raw);
});
