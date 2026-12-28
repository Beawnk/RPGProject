import {
	canReplyTo,
	messageCounter,
	newClientCmdId,
	openChapterOf,
	type Channel,
	type MessageCounter,
	type PostMessageInput,
	type TextBlockType,
} from "@rpg/core";
import type { KeyboardEvent, RefObject } from "react";
import { useConnectionView } from "@/features/connection/useConnectionView";
import type { Destination } from "@/features/whisper/labels";
import { useRecipients } from "@/features/whisper/useRecipients";
import { ApiError, postMessage } from "@/services/api";
import {
	replyCancelled,
	sendFailed,
	sendStarted,
	sendSucceeded,
	type SendState,
} from "@/store/composerSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { eventsReceived, reportRefusal, showChapterEnd } from "@/store/tableSlice";
import { errorText, strings } from "@/strings";
import { blocksToSend, FIRST_BLOCK_ID } from "./draftBlocks";
import { useDraftBlocks, type DraftBlocks } from "./useDraftBlocks";

const fillRandom = (bytes: Uint8Array<ArrayBuffer>) => crypto.getRandomValues(bytes);

export interface MessageSender {
	/** The blocks being written, and the changes to them. */
	draft: DraftBlocks;
	/** FEED-04: the table, a whisper, or `blocked` (nothing can be sent). */
	destination: Destination;
	/** The message answers a whisper, so its destination is who is in it (Phase 2.1 D-10). */
	locked: boolean;
	/** Who will read what was written before they entered "Para:" (ReplyWarning). */
	warned: string[];
	sendState: SendState;
	/** FEED-11: a message is being answered, so Esc in a box is taken (`data-owns-escape`). */
	answering: boolean;
	/** The message can no longer be answered: nothing is sent until the answer is cancelled. */
	replyUnavailable: boolean;
	/** pt-BR text of a failed send (null when there is none). */
	error: string | null;
	canSend: boolean;
	send: () => Promise<void>;
	/** "Tentar novamente": sends again, with the focus in the box of the last block. */
	retry: () => Promise<void>;
	/** D-12, from the same count the server uses. */
	counter: MessageCounter;
	/** False once a drop outlives its grace: "Enviar" turns off and the text stays. */
	connected: boolean;
	/** The table is still opening: the box is disabled and says "Conectando…". */
	opening: boolean;
	/**
	 * Enter sends, Shift+Enter breaks the line, Esc cancels the answer in progress; a key of an IME
	 * composition does nothing.
	 */
	onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
}

/**
 * Draft, send and retry shared by the story's composer and the Conversa's (D-12). The draft and
 * its pending id live in the store, per table and channel. A failed send keeps both, and sending
 * the same content again reuses the clientCmdId, so the server never stores it twice; any change
 * (text, `type`, recipients or the message answered) changes the signature and gets a new id, so a retry never answers
 * with a message that went to other people (T-02-04-04).
 */
export function useMessageSender({
	tableId,
	channel,
	type,
	formRef,
}: {
	tableId: string;
	channel: Channel;
	/** The type of the one block of an untouched draft. */
	type: TextBlockType;
	/** The form of the composer, so the focus finds its boxes. */
	formRef: RefObject<HTMLFormElement | null>;
}): MessageSender {
	const dispatch = useAppDispatch();
	// During RECONNECT_GRACE_MS of a drop the composer still counts as connected: sending is an
	// HTTP POST with an idempotent clientCmdId, so it lands or fails with the text kept. After the
	// grace "Enviar" turns off and the text stays (author, 2026-12-17).
	const { status, online: connected } = useConnectionView();
	const seated = useAppSelector(({ table }) =>
		table.seats.some((seat) => seat.id === table.mySeatId),
	);
	const box = useDraftBlocks({ tableId, channel, type, formRef });
	const chapters = useAppSelector((state) => state.table.feed.chapters);
	const chaptersRevision = useAppSelector((state) => state.table.feed.chaptersRevision);

	const { destination, locked } = useRecipients(tableId, channel);
	// Sorted: the same people chosen in another order are the same message.
	const to = destination.kind === "whisper" ? [...destination.to].sort() : [];

	const { draft, blocks } = box;
	const { pending, reply } = draft;
	const sent = blocksToSend(blocks);
	const content = { channel, blocks: sent, to, replyTo: reply?.original.seq ?? null };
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
	const counter = messageCounter(blocks.map((block) => block.text));
	// D-09: also when another session opened meanwhile, without trying. A send on its way may have
	// arrived in time, so it waits for its own answer.
	const place = channel === "story" ? (openChapterOf(chapters)?.number ?? null) : null;
	const replyUnavailable =
		reply !== null &&
		sendState !== "sending" &&
		(draft.replyRefused === true || !canReplyTo({ type: "message", ...reply.original }, place));
	// A blocked whisper is refused here: `to` is empty then, and [] would mean the whole table.
	const canSend =
		destination.kind !== "blocked" &&
		!replyUnavailable &&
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
			// The empty draft draws one block again: its box takes the focus once it is on screen.
			if (box.mayRefocus()) box.requestFocus({ id: FIRST_BLOCK_ID, part: "box" });
			dispatch(sendSucceeded({ ...key, firstType: sent[0]?.type }));
			const number = event.chapterNumber;
			if (number !== null) void dispatch(showChapterEnd({ tableId, number }));
		} catch (error) {
			// Phase 2 D-15: the session closed before the message arrived. Its text and id stay too.
			const code = error instanceof ApiError ? error.code : null;
			dispatch(
				sendFailed({
					...key,
					...(code === "no_open_chapter" && { refusedRevision: chaptersRevision }),
					...(code === "reply_unavailable" && { replyRefused: true }),
				}),
			);
			dispatch(reportRefusal(tableId, error));
		}
	}

	function retry() {
		// The link that was pressed leaves the page with the error: the focus needs somewhere to be.
		if (canSend) box.requestFocus({ id: blocks.at(-1)!.id, part: "box" });
		return send();
	}

	function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
		if (event.nativeEvent.isComposing) return;
		if (event.key === "Escape" && reply) dispatch(replyCancelled({ tableId, channel }));
		if (event.key !== "Enter" || event.shiftKey) return;
		event.preventDefault();
		// A key still down from somewhere else (the Enter that chose an item of the "+") never sends.
		if (event.repeat) return;
		void send();
	}

	return {
		draft: box,
		destination,
		locked,
		warned: draft.warned,
		sendState,
		answering: reply !== null,
		replyUnavailable,
		error:
			sendState !== "failed"
				? null
				: refused
					? errorText.no_open_chapter()
					: strings.composer.sendError,
		canSend,
		send,
		retry,
		counter,
		connected,
		opening,
		onKeyDown,
	};
}
