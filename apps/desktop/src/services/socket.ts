import {
	PING_INTERVAL_MS,
	PONG_TIMEOUT_MS,
	serverMessageSchema,
	storyMissing,
	WS_CONNECT_TIMEOUT_MS,
} from "@rpg/core";
import ReconnectingWebSocket from "partysocket/ws";
import { platform } from "@/platform";
import { getSnapshot, wsTicket } from "@/services/api";
import { heartbeatStep } from "@/services/heartbeat";
import {
	connectionChanged,
	connectionLost,
	connectionOpened,
	retryRequested,
} from "@/store/connectionSlice";
import { store } from "@/store/store";
import {
	chaptersUpdated,
	eventsReceived,
	presenceChanged,
	seatsUpdated,
	snapshotLoaded,
} from "@/store/tableSlice";

/** What "Tentar agora" needs from the open table's connection (one table at a time). */
type Connection = { restart: () => void };

let activeConnection: Connection | null = null;

/**
 * "Tentar agora" (UI-SPEC): starts a new attempt right away and restarts the 30 s count.
 * WR-51: partysocket's reconnect() does nothing while its backoff wait is pending (up to
 * 10 s), so the connection swaps in a fresh socket instead. Automatic retries go on regardless.
 */
export function reconnectNow(): void {
	if (!activeConnection) return;
	store.dispatch(retryRequested(Date.now()));
	activeConnection.restart();
}

/**
 * FEED-07 (D-02: lives outside React and talks to the store). Opens the table's live
 * connection and keeps it open: every attempt fetches a fresh one-time ticket, so the device
 * token never goes into a URL. Returns a function that closes the connection for good.
 */
export function connectTable(tableId: string): () => void {
	let stopped = false;
	const dispatch = store.dispatch;
	dispatch(connectionChanged("connecting"));

	// Pitfall 11: a ping every PING_INTERVAL_MS keeps this seat online (the room answers "pong"
	// without waking up). A ping with no pong within PONG_TIMEOUT_MS is one miss, and only
	// MAX_MISSED_PONGS misses in a row (any pong resets) mean a dead link, so one lost pong on a
	// shaky network no longer drops the table (author, 2026-12-17; heartbeatStep decides).
	let pingTimer: ReturnType<typeof setInterval> | undefined;
	let pongTimer: ReturnType<typeof setTimeout> | undefined;
	let missedPongs = 0;
	const stopHeartbeat = () => {
		clearInterval(pingTimer);
		clearTimeout(pongTimer);
		pingTimer = undefined;
		pongTimer = undefined;
		missedPongs = 0;
	};

	/** Snapshot reads in flight (a reconnection may start one while another still waits). */
	let reads = 0;

	/**
	 * Reads the snapshot into the store. A failed read is not repeated here: the feed on screen
	 * stays, and the next reconnection or push tries again.
	 */
	const readSnapshot = async (): Promise<void> => {
		reads += 1;
		let loaded = false;
		try {
			const snapshot = await getSnapshot(tableId);
			if (!stopped) {
				dispatch(snapshotLoaded(snapshot));
				loaded = true;
			}
		} catch {
			// Offline or refused: see above.
		} finally {
			reads -= 1;
		}
		if (loaded) loadMissingStory();
	};

	/**
	 * Phase 2 D-13: the session on screen changed to one the client knew but has no messages of
	 * (core storyMissing), so they are read, one read at a time. A read that comes back older than
	 * the push that asked for it leaves the story missing, and then one more is made.
	 */
	const loadMissingStory = (): void => {
		const { table } = store.getState();
		if (stopped || reads > 0 || table.tableId !== tableId || !storyMissing(table.feed)) return;
		void readSnapshot();
	};

	/** Builds one socket with its listeners; only the current socket of a live connection acts. */
	const open = (): ReconnectingWebSocket => {
		const socket = new ReconnectingWebSocket(
			async () => {
				const ticket = await wsTicket(tableId);
				return `${platform.wsBase()}/api/tables/${encodeURIComponent(tableId)}/ws?t=${encodeURIComponent(ticket)}`;
			},
			undefined,
			// Commands go over HTTP: nothing is ever queued on the socket (T-06-06).
			// connectionTimeout: see WS_CONNECT_TIMEOUT_MS (a slow handshake gets 10 s, not 4 s).
			{ maxEnqueuedMessages: 0, connectionTimeout: WS_CONNECT_TIMEOUT_MS },
		);
		const current = () => !stopped && ws === socket;

		const ping = () => {
			if (!current() || socket.readyState !== socket.OPEN) return;
			socket.send("ping");
			if (pongTimer === undefined) {
				pongTimer = setTimeout(() => {
					pongTimer = undefined;
					if (!current()) return;
					const step = heartbeatStep(missedPongs, "timeout");
					missedPongs = step.missed;
					if (step.reconnect) socket.reconnect();
				}, PONG_TIMEOUT_MS);
			}
		};

		socket.addEventListener("open", () => {
			if (!current()) return;
			stopHeartbeat();
			pingTimer = setInterval(ping, PING_INTERVAL_MS);
			dispatch(connectionOpened(Date.now()));
			// Socket first, snapshot second, on the first open and after every reconnection: events
			// pushed while the snapshot loads are placed by core applySnapshot, so whatever happened
			// during a drop shows up, and nothing is lost or shown twice.
			void readSnapshot();
		});

		socket.addEventListener("message", (event) => {
			if (!current() || typeof event.data !== "string") return;
			if (event.data === "pong") {
				clearTimeout(pongTimer);
				pongTimer = undefined;
				missedPongs = heartbeatStep(missedPongs, "pong").missed;
				return;
			}
			let json: unknown;
			try {
				json = JSON.parse(event.data);
			} catch {
				return;
			}
			// T-06-08: anything that does not match the protocol is ignored.
			const parsed = serverMessageSchema.safeParse(json);
			if (!parsed.success) return;
			const message = parsed.data;
			// CR-51: every push names its table, so the slice drops it if another table is on screen.
			if (message.type === "events") dispatch(eventsReceived({ tableId, events: message.events }));
			else if (message.type === "seats") dispatch(seatsUpdated({ tableId, seats: message.seats }));
			else if (message.type === "chapters") {
				dispatch(chaptersUpdated({ tableId, chapters: message.chapters }));
			} else dispatch(presenceChanged({ tableId, online: message.online }));
			if (message.type === "events" || message.type === "chapters") loadMissingStory();
		});

		socket.addEventListener("close", () => {
			if (!current()) return;
			stopHeartbeat();
			dispatch(connectionLost(Date.now()));
		});
		// A failed attempt that never got a socket (no ticket: server unreachable) only fires "error".
		socket.addEventListener("error", () => {
			if (current()) dispatch(connectionLost(Date.now()));
		});

		return socket;
	};

	let ws: ReconnectingWebSocket = open();

	const connection: Connection = {
		restart: () => {
			if (stopped) return;
			const previous = ws;
			stopHeartbeat();
			ws = open();
			previous.close(1000, "retry");
		},
	};
	activeConnection = connection;

	return () => {
		stopped = true;
		stopHeartbeat();
		if (activeConnection === connection) activeConnection = null;
		ws.close(1000, "leave");
	};
}
