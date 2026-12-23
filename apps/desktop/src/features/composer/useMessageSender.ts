import {
	messageCounter,
	newClientCmdId,
	type Channel,
	type MessageCounter,
	type PostMessageInput,
} from "@rpg/core";
import { useRef, type KeyboardEvent, type RefObject } from "react";
import { useConnectionView } from "@/features/connection/useConnectionView";
import type { Destination } from "@/features/whisper/labels";
import { useRecipients } from "@/features/whisper/useRecipients";
import { ApiError, postMessage } from "@/services/api";
import {
	draftChanged,
	emptyDraft,
	sendFailed,
	sendStarted,
	sendSucceeded,
	type SendState,
} from "@/store/composerSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { eventsReceived, reportRefusal, showChapterEnd } from "@/store/tableSlice";
import { errorText, strings } from "@/strings";

const fillRandom = (bytes: Uint8Array<ArrayBuffer>) => crypto.getRandomValues(bytes);

/** What a channel sends besides the channel itself, the text, the recipients and the id. */
export type MessageBody<C extends Channel> = Omit<
	Extract<PostMessageInput, { channel: C }>,
	"channel" | "text" | "to" | "clientCmdId"
>;

export interface MessageSender {
	text: string;
	setText: (text: string) => void;
	/** FEED-04: the table, a whisper, or `blocked` (nothing can be sent). */
	destination: Destination;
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
 * (text, `body` or recipients) changes the signature and gets a new id, so a retry never answers
 * with a message that went to other people (T-02-04-04).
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
	const chaptersRevision = useAppSelector((state) => state.table.feed.chaptersRevision);
	const boxRef = useRef<HTMLTextAreaElement>(null);

	const { destination } = useRecipients(tableId, channel);
	// Sorted: the same people chosen in another order are the same message.
	const to = destination.kind === "whisper" ? [...destination.to].sort() : [];

	const { text, pending } = draft;
	const content = { channel, ...body, text, to };
	const signature = JSON.stringify(content);
	const refused = draft.refusedRevision !== undefined;
	// A failure belongs to the content that failed: another mode or text starts clean. A refusal for
	// having no open session also ends with the next chapter list, which shows how things are now.
	const failureIsOver =
		pending?.signature !== signature || (refused && draft.refusedRevision !== chaptersRevision);
	const sendState = draft.sendState === "failed" && failureIsOver ? "idle" : draft.sendState;
	// UI-SPEC "Abrindo a mesa": until the socket first opens (or the seat is known) the box is
	// disabled. A drop later never disables it.
	const opening = status === "connecting" || !seated;
	const counter = messageCounter(text);
	// A blocked whisper is refused here: `to` is empty then, and [] would mean the whole table.
	const canSend =
		destination.kind !== "blocked" &&
		connected &&
		!opening &&
		counter.sendable &&
		sendState !== "sending";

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
			const number = event.chapterNumber;
			if (number !== null) void dispatch(showChapterEnd({ tableId, number }));
			refocus(boxRef.current);
		} catch (error) {
			// Phase 2 D-15: the session closed before the message arrived. Its text and id stay too.
			const noSession = error instanceof ApiError && error.code === "no_open_chapter";
			dispatch(sendFailed(noSession ? { ...key, refusedRevision: chaptersRevision } : key));
			dispatch(reportRefusal(tableId, error));
		}
	}

	function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
		if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
		event.preventDefault();
		void send();
	}

	return {
		text,
		destination,
		setText: (value) => dispatch(draftChanged({ tableId, channel, text: value })),
		sendState,
		error:
			sendState !== "failed"
				? null
				: refused
					? errorText.no_open_chapter()
					: strings.composer.sendError,
		canSend,
		send,
		counter,
		connected,
		opening,
		boxRef,
		onKeyDown,
	};
}
