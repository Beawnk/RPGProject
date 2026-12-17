import { MAX_MISSED_PONGS } from "@rpg/core";

/** What happened to the last ping: its "pong" arrived, or PONG_TIMEOUT_MS passed without one. */
export type HeartbeatEvent = "pong" | "timeout";

export interface HeartbeatResult {
	/** Pings in a row without a pong, after this event. */
	missed: number;
	/** True when the link counts as dead and the socket should reconnect. */
	reconnect: boolean;
}

/**
 * The heartbeat rule (author, 2026-12-17): a ping with no pong within PONG_TIMEOUT_MS is one miss,
 * and only MAX_MISSED_PONGS misses in a row mean a dead link; any pong, even a late one, resets
 * the count. When it says reconnect the count starts over, since the next socket starts clean.
 * It only decides: socket.ts owns the timers and the socket.
 */
export function heartbeatStep(missed: number, event: HeartbeatEvent): HeartbeatResult {
	if (event === "pong") return { missed: 0, reconnect: false };
	const next = missed + 1;
	if (next >= MAX_MISSED_PONGS) return { missed: 0, reconnect: true };
	return { missed: next, reconnect: false };
}
