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
 * T-06-06: at most 60 messages per 60 s per device (MESSAGE_LIMITER binding), so one device
 * cannot burn the free daily quota. Runs after requireDevice, which sets c.var.device.
 */
export const limitByDevice = createMiddleware<AppEnv>(async (c, next) => {
	const { success } = await c.env.MESSAGE_LIMITER.limit({ key: c.var.device.deviceId });
	if (!success) return errorResponse(c, "rate_limited");
	await next();
});
