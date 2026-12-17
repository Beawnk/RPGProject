import { RECONNECTED_NOTICE_MS, RECONNECT_FAILED_AFTER_MS } from "@rpg/core";
import type { ConnectionState } from "@/store/connectionSlice";

/** What the connection band shows (UI-SPEC "Estados de conexão"). */
export type BannerState = "none" | "reconnecting" | "failed" | "reconnected";

/**
 * Pure: the band for a connection state at time `now`. A drop says "reconnecting" and, after
 * RECONNECT_FAILED_AFTER_MS, "failed" (automatic retries go on); a reopen after a drop says
 * "reconnected" for RECONNECTED_NOTICE_MS. Connected or still opening: nothing.
 */
export function bannerState(connection: ConnectionState, now: number): BannerState {
	const { status, lostAt, reconnectedAt } = connection;
	if (status === "failed") return "failed";
	if (status === "reconnecting") {
		return lostAt !== null && now - lostAt >= RECONNECT_FAILED_AFTER_MS ? "failed" : "reconnecting";
	}
	if (status === "open" && reconnectedAt !== null && now - reconnectedAt < RECONNECTED_NOTICE_MS) {
		return "reconnected";
	}
	return "none";
}

/** When bannerState will change by itself (a time mark still ahead of `now`), or null. */
export function nextBannerChangeAt(connection: ConnectionState, now: number): number | null {
	const { status, lostAt, reconnectedAt } = connection;
	let at: number | null = null;
	if (status === "reconnecting" && lostAt !== null) at = lostAt + RECONNECT_FAILED_AFTER_MS;
	if (status === "open" && reconnectedAt !== null) at = reconnectedAt + RECONNECTED_NOTICE_MS;
	return at !== null && at > now ? at : null;
}
