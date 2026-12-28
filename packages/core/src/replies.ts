import { excerptOf } from "./blocks";
import { applyEdits, isEdit, type Current } from "./edits";
import type { Quote, StoredEvent, TableEvent } from "./events";
import type { Seat } from "./seats";
import type { FeedState } from "./sync";
import { visibleTo, type Viewer } from "./visibility";

/**
 * FEED-11, Phase 2.1 D-09: whether a message can be answered from this place: a message (not a line
 * of the system, nor an edit) of the same session, or of the Conversa when `chapterNumber` is null.
 */
export function canReplyTo(
	original: Pick<TableEvent, "type" | "chapterNumber">,
	chapterNumber: number | null,
): boolean {
	return original.type === "message" && original.chapterNumber === chapterNumber;
}

/**
 * FEED-11, Phase 2.1 D-10: who an answer to a whisper goes to: everybody in it who is still at the
 * table, without the one who answers. Null when the original was for the whole table: its answer
 * goes to whoever its author chooses. The room checks with it and the screen shows it, so both
 * agree. The author of the whisper comes first, because the screen shows one name of three or more.
 */
export function replyParticipants(
	original: Pick<TableEvent, "seatId" | "audience">,
	seats: readonly Pick<Seat, "id" | "status">[],
	authorId: string,
): string[] | null {
	if (original.audience.kind === "table") return null;
	const active = new Set(seats.filter((seat) => seat.status === "active").map((seat) => seat.id));
	return [original.seatId, ...original.audience.to].filter(
		(id) => id !== authorId && active.has(id),
	);
}

/**
 * FEED-11: whether a new message may answer this one. The room decides with it, about an original
 * the author can see. The answer to a whisper goes to exactly the people of replyParticipants
 * (T-02.1-07-01): one more would show the secret, and one fewer would leave somebody out of it.
 */
export function replyAllowed({
	original,
	chapterNumber,
	seats,
	authorId,
	to,
}: {
	original: Pick<TableEvent, "type" | "chapterNumber" | "seatId" | "audience">;
	/** Where the answer goes: the open session, or null for the Conversa. */
	chapterNumber: number | null;
	seats: readonly Pick<Seat, "id" | "status">[];
	authorId: string;
	/** Who the answer was sent to, in any order; empty is the whole table. */
	to: readonly string[];
}): boolean {
	if (!canReplyTo(original, chapterNumber)) return false;
	const people = replyParticipants(original, seats, authorId);
	if (people === null) return true;
	return people.length > 0 && JSON.stringify(people.sort()) === JSON.stringify([...to].sort());
}

/** The messages a batch of events answers, by seq, each one with its text of now. */
export type QuotedMessages = ReadonlyMap<number, Current<StoredEvent>>;

/** From the originals and their newest edits, in any order. */
export function quotedMessages(rows: readonly StoredEvent[]): QuotedMessages {
	return new Map(applyEdits(rows).map((event) => [event.seq, event]));
}

/**
 * FEED-11, Phase 2.1 D-11: the only function that turns a stored event into what one reader gets
 * (T-02.1-06-02, T-02.1-06-03). The excerpt is content of another message, so it goes only to who
 * may see that message. Whoever may not gets the same event as if it answered nothing.
 */
export function wireEvent(
	{ replyTo, ...event }: StoredEvent,
	quoted: QuotedMessages,
	viewer: Viewer,
): TableEvent {
	const original = replyTo === null ? undefined : quoted.get(replyTo);
	if (original?.type !== "message" || !visibleTo(original, viewer))
		return { ...event, reply: null };
	return {
		...event,
		reply: {
			seq: original.seq,
			seatId: original.seatId,
			excerpt: excerptOf(original.blocks),
			textSeq: original.latestEditSeq ?? original.seq,
		},
	};
}

/**
 * FEED-11, Phase 2.1 D-11: what a quoted message says now, from what the client holds: the message
 * when its window has it, or else an edit of it that waits for its page and is newer than the text
 * that came, or else the text that came. So a live edit changes a quote with no frame of its own.
 */
export function currentExcerpt(
	feed: Pick<FeedState, "story" | "conversation" | "pending">,
	reply: Pick<Quote, "seq" | "excerpt" | "textSeq">,
): string {
	for (const window of [feed.story, feed.conversation]) {
		const [original] = applyEdits(
			(window?.events ?? []).filter(
				(event) => event.seq === reply.seq || event.targetSeq === reply.seq,
			),
		);
		// Older than the text that came: a live answer got here before the edits a drop hid.
		if (original && (original.latestEditSeq ?? original.seq) >= reply.textSeq) {
			return excerptOf(original.blocks);
		}
	}
	const edit = feed.pending
		.filter((event) => isEdit(event) && event.targetSeq === reply.seq)
		.filter((event) => event.seq > reply.textSeq)
		.sort((a, b) => b.seq - a.seq)[0];
	return edit ? excerptOf(edit.blocks) : reply.excerpt;
}
