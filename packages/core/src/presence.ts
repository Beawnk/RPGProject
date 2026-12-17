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
