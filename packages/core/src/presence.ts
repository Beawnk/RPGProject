import { PRESENCE_STALE_MS } from "./limits";

/** What the room knows about one of its sockets when it computes presence. */
export type SocketInfo = {
	seatId: string;
	/** readyState is OPEN (a socket that is closing does not count). */
	open: boolean;
	/** When the socket last pinged (auto-response timestamp), or null if it never did. */
	lastPingAt: number | null;
	connectedAt: number;
};

export type Presence = {
	/** Seat ids with at least one open, fresh socket: unique and sorted. */
	online: string[];
	/** Indexes (into the input) of open sockets that stopped pinging and must be closed. */
	stale: number[];
};

/**
 * D-14/ACCS-07: a seat is online exactly while it has an open socket whose last sign of life
 * (last ping, or the connection itself if it never pinged) is at most `staleMs` old. Two
 * sockets of the same seat count once. Pure: the room passes the clock in.
 */
export function computePresence(
	sockets: readonly SocketInfo[],
	now: number,
	staleMs: number = PRESENCE_STALE_MS,
): Presence {
	const online = new Set<string>();
	const stale: number[] = [];
	sockets.forEach((socket, index) => {
		if (!socket.open) return;
		const lastSeen = socket.lastPingAt ?? socket.connectedAt;
		if (now - lastSeen > staleMs) {
			stale.push(index);
			return;
		}
		online.add(socket.seatId);
	});
	return { online: [...online].sort(), stale };
}

/**
 * T-10-03: when the room's single sweep alarm should fire next, so a silent socket is dropped
 * about `staleMs` after its last sign of life instead of up to two sweep periods later. It is the
 * moment the oldest open, fresh socket would turn stale (1 ms past the limit, since a socket
 * exactly `staleMs` old still counts). Closed sockets and open ones already stale (the room is
 * closing them) are ignored; null when no open, fresh socket remains, so an empty table has no
 * alarm. Pure: the room passes the clock in.
 */
export function nextSweepAt(
	sockets: readonly SocketInfo[],
	now: number,
	staleMs: number = PRESENCE_STALE_MS,
): number | null {
	let next: number | null = null;
	for (const socket of sockets) {
		if (!socket.open) continue;
		const lastSeen = socket.lastPingAt ?? socket.connectedAt;
		if (now - lastSeen > staleMs) continue;
		const at = lastSeen + staleMs + 1;
		if (next === null || at < next) next = at;
	}
	return next;
}
