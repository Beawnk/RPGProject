import { z } from "./zod";
import type { Chapter } from "./chapters";
import { clientCmdIdSchema } from "./commands";
import type { ErrorCode } from "./errors";
import type { EventType, TableEvent } from "./events";
import { MAX_VERSIONS } from "./limits";
import { messageTextSchema } from "./messages";

/**
 * Body of POST /api/tables/:tableId/messages/:seq/edits (FEED-05, Phase 2 D-12): only the new
 * text. Strict, because who reads the message, its type and its chapter are copied from the
 * original by the room; a client that sends any of them is refused (T-02-10-01).
 */
export const editMessageSchema = z
	.object({ text: messageTextSchema, clientCmdId: clientCmdIdSchema })
	.strict();

export type EditMessageInput = z.infer<typeof editMessageSchema>;

/**
 * Phase 2 D-09: what its author may edit. A closed list, so a new event type cannot be edited
 * until somebody adds it here. Rolls must never be added (FEED-05).
 */
export const EDITABLE_TYPES: readonly EventType[] = ["narration", "action", "speech", "ooc"];

export type EditRefusal = Extract<ErrorCode, "invalid_input" | "not_author" | "chapter_closed">;

/**
 * Why a seat cannot edit an event, or null when it can (Phase 2 D-09, D-11): only the author, at
 * any time, while its session is open. The Conversa has no session, so it never closes. The room
 * decides with this, and the screen uses the same rule to offer the button.
 */
export function editRefusal({
	original,
	seatId,
	chapters,
}: {
	original: Pick<TableEvent, "type" | "seatId" | "chapterNumber">;
	seatId: string;
	chapters: readonly Pick<Chapter, "number" | "closedAt">[];
}): EditRefusal | null {
	if (!EDITABLE_TYPES.includes(original.type)) return "invalid_input";
	if (original.seatId !== seatId) return "not_author";
	if (original.chapterNumber === null) return null;
	const chapter = chapters.find((item) => item.number === original.chapterNumber);
	return chapter?.closedAt === null ? null : "chapter_closed";
}

/**
 * Whether a repeated clientCmdId is a retry of the stored edit: same message and same text. The
 * same rule as isSameMessage (IN-03), so an id used by a message is never taken for an edit.
 */
export function isSameEdit(
	stored: Pick<TableEvent, "type" | "body" | "targetSeq">,
	edit: { targetSeq: number; text: string },
): boolean {
	return (
		stored.type === "message.edited" &&
		stored.targetSeq === edit.targetSeq &&
		stored.body === edit.text
	);
}

/**
 * Answer of GET /api/tables/:tableId/messages/:seq/versions (FEED-05, Phase 2 D-10): what the
 * message said, oldest first. The first one is always the original; `seq` is the event that wrote
 * each text.
 */
export const versionsSchema = z.object({
	versions: z
		.object({
			seq: z.number().int().positive(),
			text: z.string(),
			createdAt: z.number().int(),
		})
		.array()
		.min(1)
		.max(MAX_VERSIONS),
});

export type Versions = z.infer<typeof versionsSchema>;
export type Version = Versions["versions"][number];

export const isEdit = (event: Pick<TableEvent, "type">): boolean => event.type === "message.edited";

/** The newest edit of each message, by the seq of the message. */
function newestEdits(events: readonly TableEvent[]): Map<number, TableEvent> {
	const newest = new Map<number, TableEvent>();
	for (const event of events) {
		if (!isEdit(event) || event.targetSeq === null) continue;
		const known = newest.get(event.targetSeq);
		if (!known || known.seq < event.seq) newest.set(event.targetSeq, event);
	}
	return newest;
}

/** The same events, with only the newest edit of each message: the one that says its text now. */
export function dropOldEdits(events: readonly TableEvent[]): TableEvent[] {
	const newest = newestEdits(events);
	return events.filter(
		(event) =>
			!isEdit(event) || (event.targetSeq !== null && newest.get(event.targetSeq) === event),
	);
}

/**
 * An event as it reads now. `editedAt` is when its text last changed and `latestEditSeq` the event
 * that changed it (both null: never).
 */
export type CurrentEvent = TableEvent & {
	editedAt: number | null;
	latestEditSeq: number | null;
};

/**
 * The events to draw: each message with the text of its newest edit, and no edits, which are not
 * rows of the feed. Order and everything else about a message stay as they were sent.
 */
export function applyEdits(events: readonly TableEvent[]): CurrentEvent[] {
	const newest = newestEdits(events);
	return events
		.filter((event) => !isEdit(event))
		.map((event) => {
			const edit = newest.get(event.seq);
			return edit
				? { ...event, body: edit.body, editedAt: edit.createdAt, latestEditSeq: edit.seq }
				: { ...event, editedAt: null, latestEditSeq: null };
		});
}
