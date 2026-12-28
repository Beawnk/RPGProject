import {
	PING_INTERVAL_MS,
	PONG_TIMEOUT_MS,
	PROTOCOL_VERSION,
	SEAT_MOVED_CLOSE,
	serverMessageSchema,
	WS_CONNECT_TIMEOUT_MS,
} from "@rpg/core";
import ReconnectingWebSocket from "partysocket/ws";
import { platform } from "@/platform";
import { ApiError, isFinalRefusal, wsTicket } from "@/services/api";
import { heartbeatStep } from "@/services/heartbeat";
import { startSync, type Sync } from "@/services/sync";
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
	showChapter,
	syncAdvanced,
	tableRefused,
	unrequestedStory,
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

	/**
	 * FEED-08: the sync of the current socket opening. partysocket reopens the same object after a
	 * drop, so "same socket" cannot tell an old loop from the new one: every close, error and
	 * restart stops the sync, and a stopped one never writes again.
	 */
	let sync: Sync | null = null;
	const stopSync = () => {
		sync?.stop();
		sync = null;
	};
	const beginSync = () => {
		stopSync();
		sync = startSync({ tableId, dispatch, getState: store.getState, onRefused: refuse });
	};

	/** Ends the connection for good: from here on every listener is silent (`stopped`). */
	const finish = (reason: string) => {
		stopped = true;
		stopHeartbeat();
		stopSync();
		if (activeConnection === connection) activeConnection = null;
		// close() also turns off partysocket's own reconnection.
		ws.close(1000, reason);
	};

	/**
	 * T-02-05-04: the table does not know this device (any more). Trying again would only burn
	 * tickets, so the connection ends and the table screen explains it. For a seat that moved
	 * (Phase 2 D-22) the close code, the ticket or a read may bring the news: any of them is enough.
	 */
	const refuse = (code: ApiError["code"]) => {
		if (stopped) return;
		finish("refused");
		dispatch(tableRefused({ tableId, code }));
	};

	/**
	 * Phase 2 D-13: a push moved the screen to a session the client knew but has no messages of
	 * (core storyMissing), so they are read. While a sync still runs, it does this itself; after a
	 * failure, the person or the next sync asks again.
	 */
	const loadMissingStory = (): void => {
		const { table } = store.getState();
		const number = unrequestedStory(table);
		if (!sync?.live() || number === null || table.feedError !== null) return;
		void dispatch(showChapter({ tableId, number }));
	};

	/** Builds one socket with its listeners; only the current socket of a live connection acts. */
	const open = (): ReconnectingWebSocket => {
		const socket = new ReconnectingWebSocket(
			async () => {
				let ticket: string;
				try {
					ticket = await wsTicket(tableId);
				} catch (error) {
					if (current() && error instanceof ApiError && isFinalRefusal(error.code)) {
						refuse(error.code);
					}
					// partysocket tries again by itself, unless refuse() closed it.
					throw error;
				}
				// The room opens no socket for a page of another version, which would ignore every frame.
				const query = new URLSearchParams({ v: String(PROTOCOL_VERSION), t: ticket });
				return `${platform.wsBase()}/api/tables/${encodeURIComponent(tableId)}/ws?${query}`;
			},
			undefined,
			// Commands go over HTTP: nothing is ever queued on the socket (T-06-06).
			// connectionTimeout: see WS_CONNECT_TIMEOUT_MS (a slow handshake gets 10 s, not 4 s).
			// shouldReconnectOnClose: partysocket starts the next attempt before any "close" listener
			// runs, so refuse() alone would come after one more ticket.
			{
				maxEnqueuedMessages: 0,
				connectionTimeout: WS_CONNECT_TIMEOUT_MS,
				shouldReconnectOnClose: (event) => event.code !== SEAT_MOVED_CLOSE,
			},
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
			// UI-SPEC "Reconexão": after a drop, "Conectado de novo." waits for the sync to finish.
			if (store.getState().connection.lostAt === null) dispatch(connectionOpened(Date.now()));
			// Socket first, reads second: whatever happens after a read arrives on this socket.
			beginSync();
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
			if (message.type === "events") {
				dispatch(eventsReceived({ tableId, events: message.events }));
				// Before the sync finishes, older events may still be missing: the cursor stays, so a
				// drop at this moment asks for them again.
				if (sync?.live()) {
					const through = Math.max(...message.events.map((item) => item.seq));
					dispatch(syncAdvanced({ tableId, through }));
				}
			} else if (message.type === "seats")
				dispatch(seatsUpdated({ tableId, seats: message.seats }));
			else if (message.type === "chapters") {
				dispatch(chaptersUpdated({ tableId, chapters: message.chapters }));
			} else dispatch(presenceChanged({ tableId, online: message.online }));
			if (message.type === "events" || message.type === "chapters") loadMissingStory();
		});

		socket.addEventListener("close", (event) => {
			if (!current()) return;
			if (event.code === SEAT_MOVED_CLOSE) return refuse("seat_moved");
			stopHeartbeat();
			stopSync();
			dispatch(connectionLost(Date.now()));
		});
		// A failed attempt that never got a socket (no ticket: server unreachable) only fires "error".
		socket.addEventListener("error", () => {
			if (!current()) return;
			stopSync();
			dispatch(connectionLost(Date.now()));
		});

		return socket;
	};

	let ws: ReconnectingWebSocket = open();

	const connection: Connection = {
		restart: () => {
			if (stopped) return;
			const previous = ws;
			stopHeartbeat();
			stopSync();
			ws = open();
			previous.close(1000, "retry");
		},
	};
	activeConnection = connection;

	return () => {
		if (!stopped) finish("leave");
	};
}
