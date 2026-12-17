import { RECONNECT_FAILED_AFTER_MS, RECONNECT_GRACE_MS, RECONNECTED_NOTICE_MS } from "@rpg/core";
import type { ConnectionState } from "@/store/connectionSlice";

/** What the connection band shows (UI-SPEC "Estados de conexão"). */
export type BannerState = "none" | "reconnecting" | "failed" | "reconnected";

/**
 * True while a drop is still inside RECONNECT_GRACE_MS (author, 2026-12-17). A negative "now
 * minus droppedAt" (the component's clock lagging the store) reads as "just happened".
 */
function inGrace({ droppedAt }: ConnectionState, now: number): boolean {
	return droppedAt !== null && now - droppedAt < RECONNECT_GRACE_MS;
}

/**
 * True when the drop that just ended was long enough to show the band, so "Conectado de novo."
 * makes sense. A drop with no start time counts as long enough.
 */
function noticeShown({ droppedAt, reconnectedAt }: ConnectionState): boolean {
	if (reconnectedAt === null) return false;
	return droppedAt === null || reconnectedAt - droppedAt >= RECONNECT_GRACE_MS;
}

/**
 * Pure: the band for a connection state at time `now`. A drop shows nothing for
 * RECONNECT_GRACE_MS (most drops on a shaky network come back sooner), then "reconnecting" and,
 * RECONNECT_FAILED_AFTER_MS after the drop or the last "Tentar agora", "failed" (automatic
 * retries go on); "Tentar agora" never brings the grace back. A reopen after a drop that was
 * shown says "reconnected" for RECONNECTED_NOTICE_MS; one that came back inside the grace says
 * nothing. Connected or still opening: nothing.
 */
export function bannerState(connection: ConnectionState, now: number): BannerState {
	const { status, lostAt, reconnectedAt } = connection;
	if (status === "failed") return "failed";
	if (status === "reconnecting") {
		if (inGrace(connection, now)) return "none";
		return lostAt !== null && now - lostAt >= RECONNECT_FAILED_AFTER_MS ? "failed" : "reconnecting";
	}
	if (
		status === "open" &&
		reconnectedAt !== null &&
		noticeShown(connection) &&
		now - reconnectedAt < RECONNECTED_NOTICE_MS
	) {
		return "reconnected";
	}
	return "none";
}

/**
 * Pure: whether the screen still treats the table as connected. True when open, or during the
 * first RECONNECT_GRACE_MS of a drop: the screen does not show the drop yet, and sending is an
 * HTTP POST with an idempotent clientCmdId, so a send during the grace either lands or fails with
 * the text kept and "Tentar de novo" (author's request of 2026-12-17; planner decision recorded in
 * the quick task's SUMMARY).
 */
export function appearsOnline(connection: ConnectionState, now: number): boolean {
	if (connection.status === "open") return true;
	return connection.status === "reconnecting" && inGrace(connection, now);
}

/**
 * When bannerState or appearsOnline will change by itself (the earliest time mark still ahead of
 * `now`: the grace end, the 30 s mark, the end of "Conectado de novo."), or null.
 */
export function nextBannerChangeAt(connection: ConnectionState, now: number): number | null {
	const { status, lostAt, reconnectedAt, droppedAt } = connection;
	const marks: number[] = [];
	if (status === "reconnecting") {
		if (droppedAt !== null) marks.push(droppedAt + RECONNECT_GRACE_MS);
		if (lostAt !== null) marks.push(lostAt + RECONNECT_FAILED_AFTER_MS);
	}
	if (status === "open" && reconnectedAt !== null && noticeShown(connection)) {
		marks.push(reconnectedAt + RECONNECTED_NOTICE_MS);
	}
	const ahead = marks.filter((at) => at > now);
	return ahead.length > 0 ? Math.min(...ahead) : null;
}
