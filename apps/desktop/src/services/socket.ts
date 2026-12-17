import { PING_INTERVAL_MS, PONG_TIMEOUT_MS, serverMessageSchema } from "@rpg/core";
import ReconnectingWebSocket from "partysocket/ws";
import { platform } from "@/platform";
import { getSnapshot, wsTicket } from "@/services/api";
import { connectionChanged } from "@/store/connectionSlice";
import { store } from "@/store/store";
import { eventsReceived, presenceChanged, seatsUpdated, snapshotLoaded } from "@/store/tableSlice";

/**
 * FEED-07 (D-02: lives outside React and talks to the store). Opens the table's live
 * connection and keeps it open: every attempt fetches a fresh one-time ticket, so the device
 * token never goes into a URL. Returns a function that closes the connection for good.
 */
export function connectTable(tableId: string): () => void {
	let stopped = false;
	const dispatch = store.dispatch;
	dispatch(connectionChanged("connecting"));

	const ws = new ReconnectingWebSocket(
		async () => {
			const ticket = await wsTicket(tableId);
			return `${platform.wsBase()}/api/tables/${encodeURIComponent(tableId)}/ws?t=${encodeURIComponent(ticket)}`;
		},
		undefined,
		// Commands go over HTTP: nothing is ever queued on the socket (T-06-06).
		{ maxEnqueuedMessages: 0 },
	);

	// Pitfall 11: a ping every PING_INTERVAL_MS keeps this seat online (the room answers "pong"
	// without waking up); no pong within PONG_TIMEOUT_MS means a dead link, so reconnect.
	let pingTimer: ReturnType<typeof setInterval> | undefined;
	let pongTimer: ReturnType<typeof setTimeout> | undefined;
	const stopHeartbeat = () => {
		clearInterval(pingTimer);
		clearTimeout(pongTimer);
		pingTimer = undefined;
		pongTimer = undefined;
	};
	const ping = () => {
		if (ws.readyState !== ws.OPEN) return;
		ws.send("ping");
		if (pongTimer === undefined) {
			pongTimer = setTimeout(() => {
				pongTimer = undefined;
				if (!stopped) ws.reconnect();
			}, PONG_TIMEOUT_MS);
		}
	};

	ws.addEventListener("open", () => {
		if (stopped) return;
		stopHeartbeat();
		pingTimer = setInterval(ping, PING_INTERVAL_MS);
		dispatch(connectionChanged("open"));
		// Socket first, snapshot second (D-11): events pushed while the snapshot loads are merged
		// by seq, so nothing is lost or shown twice.
		getSnapshot(tableId)
			.then((snapshot) => {
				if (!stopped) dispatch(snapshotLoaded(snapshot));
			})
			.catch(() => {
				// The next reconnection reloads it; the feed already on screen stays.
			});
	});

	ws.addEventListener("message", (event) => {
		if (stopped || typeof event.data !== "string") return;
		if (event.data === "pong") {
			clearTimeout(pongTimer);
			pongTimer = undefined;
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
		if (message.type === "events") dispatch(eventsReceived(message.events));
		else if (message.type === "seats") dispatch(seatsUpdated(message.seats));
		else dispatch(presenceChanged(message.online));
	});

	ws.addEventListener("close", () => {
		stopHeartbeat();
		if (!stopped) dispatch(connectionChanged("reconnecting"));
	});

	return () => {
		stopped = true;
		stopHeartbeat();
		ws.close(1000, "leave");
	};
}
