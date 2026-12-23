import { createMiddleware } from "hono/factory";
import type { AppEnv } from "./app";
import { errorResponse } from "./errors";

/**
 * T-04-01 / Pitfall 7: at most 30 requests per 60 s per client IP (PUBLIC_LIMITER binding in
 * wrangler.jsonc) on device creation, invite preview and join, so invite codes cannot be
 * enumerated. Requests without the Cloudflare IP header share the 'unknown' bucket.
 */
export const limitByIp = createMiddleware<AppEnv>(async (c, next) => {
	const key = c.req.header("cf-connecting-ip") ?? "unknown";
	const { success } = await c.env.PUBLIC_LIMITER.limit({ key });
	if (!success) return errorResponse(c, "rate_limited");
	await next();
});

/**
 * CR-01: the WebSocket upgrade is public at the gate (it carries a ticket, not the token), so it
 * is limited per IP too. Same PUBLIC_LIMITER binding, but its own `ws:` bucket, so reconnects
 * never eat into the join/preview budget of friends sharing one IP.
 */
export const limitSocketsByIp = createMiddleware<AppEnv>(async (c, next) => {
	const key = `ws:${c.req.header("cf-connecting-ip") ?? "unknown"}`;
	const { success } = await c.env.PUBLIC_LIMITER.limit({ key });
	if (!success) return errorResponse(c, "rate_limited");
	await next();
});

/**
 * T-06-06: at most 60 messages per 60 s per device (MESSAGE_LIMITER binding), so one device
 * cannot burn the free daily quota. Runs after requireDevice, which sets c.var.device.
 */
export const limitByDevice = createMiddleware<AppEnv>(async (c, next) => {
	const { success } = await c.env.MESSAGE_LIMITER.limit({ key: c.var.device.deviceId });
	if (!success) return errorResponse(c, "rate_limited");
	await next();
});

/**
 * WR-01: every other authenticated write (create table, new/cancelled invite, WebSocket ticket,
 * rename) shares one budget of 60 per 60 s per device. Same MESSAGE_LIMITER binding, but its
 * own `write:` bucket, so it never eats into the message budget. Runs after requireDevice.
 */
export const limitWritesByDevice = createMiddleware<AppEnv>(async (c, next) => {
	const { success } = await c.env.MESSAGE_LIMITER.limit({
		key: `write:${c.var.device.deviceId}`,
	});
	if (!success) return errorResponse(c, "rate_limited");
	await next();
});

/**
 * T-02-02-02: feed reads (the snapshot, the catch-up), 60 per 60 s per device. Same MESSAGE_LIMITER binding,
 * but its own `read:` bucket, so opening a table never eats into the message or write budget.
 */
export const limitReadsByDevice = createMiddleware<AppEnv>(async (c, next) => {
	const { success } = await c.env.MESSAGE_LIMITER.limit({ key: `read:${c.var.device.deviceId}` });
	if (!success) return errorResponse(c, "rate_limited");
	await next();
});

/**
 * T-02-12-03: read cursors, 60 per 60 s per device. Same MESSAGE_LIMITER binding, but its own
 * `cursor:` bucket: the app sends them by itself, so they never eat into what the person does.
 */
export const limitCursorsByDevice = createMiddleware<AppEnv>(async (c, next) => {
	const { success } = await c.env.MESSAGE_LIMITER.limit({
		key: `cursor:${c.var.device.deviceId}`,
	});
	if (!success) return errorResponse(c, "rate_limited");
	await next();
});
