import {
	messageCounter,
	newClientCmdId,
	type Channel,
	type MessageCounter,
	type PostMessageInput,
} from "@rpg/core";
import { useRef, type KeyboardEvent, type RefObject } from "react";
import { useConnectionView } from "@/features/connection/useConnectionView";
import { postMessage } from "@/services/api";
import {
	draftChanged,
	emptyDraft,
	sendFailed,
	sendStarted,
	sendSucceeded,
	type SendState,
} from "@/store/composerSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { eventsReceived } from "@/store/tableSlice";
import { strings } from "@/strings";

const fillRandom = (bytes: Uint8Array<ArrayBuffer>) => crypto.getRandomValues(bytes);

/** What a channel sends besides the channel itself, the text and the id. */
export type MessageBody<C extends Channel> = Omit<
	Extract<PostMessageInput, { channel: C }>,
	"channel" | "text" | "clientCmdId"
>;

export interface MessageSender {
	text: string;
	setText: (text: string) => void;
	sendState: SendState;
	/** pt-BR text of a failed send (null when there is none). */
	error: string | null;
	canSend: boolean;
	send: () => Promise<void>;
	/** D-12, from the same count the server uses. */
	counter: MessageCounter;
	/** False once a drop outlives its grace: "Enviar" turns off and the text stays. */
	connected: boolean;
	/** The table is still opening: the box is disabled and says "Conectando…". */
	opening: boolean;
	boxRef: RefObject<HTMLTextAreaElement | null>;
	/** Enter sends, Shift+Enter breaks the line, Enter of an IME composition does neither. */
	onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
}

/**
 * Back to the box after a send, unless the person already moved to something else (with two
 * composers on screen, a slow answer must not pull the focus out of the other one).
 */
function refocus(box: HTMLTextAreaElement | null) {
	const active = document.activeElement;
	const free = active === null || active === document.body;
	if (box && (free || box.form?.contains(active))) box.focus();
}

/**
 * Draft, send and retry shared by the story's composer and the Conversa's (D-12). The draft and
 * its pending id live in the store, per table and channel. A failed send keeps both, and sending
 * the same content again reuses the clientCmdId, so the server never stores it twice; any change
 * (text or `body`) changes the signature and gets a new id.
 */
export function useMessageSender<C extends Channel>({
	tableId,
	channel,
	body,
}: {
	tableId: string;
	channel: C;
	body: MessageBody<C>;
}): MessageSender {
	const dispatch = useAppDispatch();
	// During RECONNECT_GRACE_MS of a drop the composer still counts as connected: sending is an
	// HTTP POST with an idempotent clientCmdId, so it lands or fails with the text kept. After the
	// grace "Enviar" turns off and the text stays (author, 2026-12-17).
	const { status, online: connected } = useConnectionView();
	const seated = useAppSelector(({ table }) =>
		table.seats.some((seat) => seat.id === table.mySeatId),
	);
	const draft = useAppSelector((state) => state.composer.drafts[tableId]?.[channel]) ?? emptyDraft;
	const boxRef = useRef<HTMLTextAreaElement>(null);

	const { text, pending } = draft;
	const content = { channel, ...body, text };
	const signature = JSON.stringify(content);
	// A failure belongs to the content that failed: another mode or text starts clean.
	const sendState =
		draft.sendState === "failed" && pending?.signature !== signature ? "idle" : draft.sendState;
	// UI-SPEC "Abrindo a mesa": until the socket first opens (or the seat is known) the box is
	// disabled. A drop later never disables it.
	const opening = status === "connecting" || !seated;
	const counter = messageCounter(text);
	const canSend = connected && !opening && counter.sendable && sendState !== "sending";

	async function send() {
		if (!canSend) return;
		const cmdId = pending?.signature === signature ? pending.cmdId : newClientCmdId(fillRandom);
		const key = { tableId, channel, cmdId };
		dispatch(sendStarted({ ...key, signature }));
		try {
			const { event } = await postMessage(tableId, {
				...content,
				clientCmdId: cmdId,
			} as PostMessageInput);
			// CR-51: dropped by the slice if the person already left this table.
			dispatch(eventsReceived({ tableId, events: [event] }));
			dispatch(sendSucceeded(key));
			refocus(boxRef.current);
		} catch {
			dispatch(sendFailed(key));
		}
	}

	function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
		if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
		event.preventDefault();
		void send();
	}

	return {
		text,
		setText: (value) => dispatch(draftChanged({ tableId, channel, text: value })),
		sendState,
		error: sendState === "failed" ? strings.composer.sendError : null,
		canSend,
		send,
		counter,
		connected,
		opening,
		boxRef,
		onKeyDown,
	};
}
