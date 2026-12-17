import { Hono } from "hono";
import { createDeviceSchema } from "@rpg/core";
import type { AppEnv } from "../app";
import { errorResponse, readJson } from "../errors";
import { limitByIp } from "../ratelimit";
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
