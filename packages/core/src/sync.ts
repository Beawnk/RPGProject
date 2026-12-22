import { z } from "./zod";
import { chapterListSchema, chapterToShow, type Chapter, type ChapterList } from "./chapters";
import {
	mergeEvents,
	tableEventSchema,
	type FeedPage,
	type Snapshot,
	type TableEvent,
} from "./events";
import { CATCH_UP_MAX_EVENTS } from "./limits";
import { isNewerRevision } from "./revision";
import { seatListSchema } from "./seats";

/**
 * What a client knows about a table's feed (Phase 2 D-13): one chapter on screen, the Conversa,
 * and the events that cannot be placed yet. The functions below are the only way it changes;
 * none of them mutates its input.
 */
export type FeedState = {
	chapters: Chapter[];
	/** The room's revision of `chapters` (null until a list arrived). */
	chaptersRevision: number | null;
	/** The chapter on screen (null: the table has none, or no snapshot arrived yet). */
	viewedChapter: number | null;
	/** Window of the chapter on screen; null while it still has to be loaded (storyMissing). */
	story: FeedPage | null;
	/** Window of the events with no chapter (the Conversa). */
	conversation: FeedPage | null;
	/** Events held until the snapshot, their chapter or their window arrives. */
	pending: TableEvent[];
	/**
	 * The sync cursor: every visible event up to this seq is accounted for. It is born with a
	 * snapshot (headSeq) and moves with catch-up pages (scannedThrough) and live frames.
	 */
	syncedThrough: number | null;
};

export const emptyFeedState: FeedState = {
	chapters: [],
	chaptersRevision: null,
	viewedChapter: null,
	story: null,
	conversation: null,
	pending: [],
	syncedThrough: null,
};

/** A chapter the client saw being born: nothing before, nothing after. */
const emptyWindow = (): FeedPage => ({
	events: [],
	hasMoreBefore: false,
	hasMoreAfter: false,
	beforeCursor: null,
	afterCursor: null,
});

/** A chapter is on screen and its window has to be loaded. */
export function storyMissing(state: FeedState): boolean {
	return state.viewedChapter !== null && state.story === null;
}

/**
 * Appends to a window, or null when the events have to wait: the window is not loaded, or it
 * does not reach the end, and appending would hide the gap (RESEARCH Pitfall 3).
 */
function appended(window: FeedPage | null, events: readonly TableEvent[]): FeedPage | null {
	if (window === null || window.hasMoreAfter) return null;
	return { ...window, events: mergeEvents(window.events, events) };
}

/**
 * Live events. Before the first snapshot all of them wait. After it, each one goes to the
 * Conversa, to the chapter on screen, or waits for a chapter the client does not know yet;
 * events of another known chapter are dropped, because they load when that chapter is opened.
 */
export function receiveEvents(state: FeedState, events: readonly TableEvent[]): FeedState {
	if (events.length === 0) return state;
	if (state.syncedThrough === null) {
		return { ...state, pending: mergeEvents(state.pending, events) };
	}

	const known = new Set(state.chapters.map((chapter) => chapter.number));
	const forStory: TableEvent[] = [];
	const forConversation: TableEvent[] = [];
	const waiting: TableEvent[] = [];
	for (const event of events) {
		if (event.chapterNumber === null) forConversation.push(event);
		else if (event.chapterNumber === state.viewedChapter) forStory.push(event);
		else if (!known.has(event.chapterNumber)) waiting.push(event);
	}

	const next: FeedState = { ...state };
	if (forStory.length > 0) {
		const story = appended(state.story, forStory);
		if (story) next.story = story;
		else waiting.push(...forStory);
	}
	if (forConversation.length > 0) {
		const conversation = appended(state.conversation, forConversation);
		if (conversation) next.conversation = conversation;
		else waiting.push(...forConversation);
	}
	if (waiting.length > 0) next.pending = mergeEvents(state.pending, waiting);
	return next;
}

/**
 * A chapter list (push, command answer or snapshot). Kept only when its revision is newer. When
 * it moves the person to another chapter (chapterToShow), a chapter the client never heard of
 * starts as an empty complete window: the room sends a chapter before its events, and a snapshot
 * reads both at the same instant, so all of its events are still to come. A chapter already known
 * may have events the client never saw, so its window is null and has to be loaded.
 */
export function applyChapters(state: FeedState, list: ChapterList): FeedState {
	if (!isNewerRevision(state.chaptersRevision, list.revision)) return state;
	const next: FeedState = {
		...state,
		chapters: list.items,
		chaptersRevision: list.revision,
	};
	if (state.syncedThrough === null) return next;

	const viewed = chapterToShow(state.viewedChapter, state.chapters, list.items);
	if (viewed !== state.viewedChapter) {
		const isNew = viewed !== null && !state.chapters.some((chapter) => chapter.number === viewed);
		next.viewedChapter = viewed;
		next.story = isNew ? emptyWindow() : null;
	}
	return receiveEvents({ ...next, pending: [] }, state.pending);
}

/**
 * True for a snapshot read before the one already applied (its answer took longer). Whatever it
 * says about the feed or the reader's own seat is older than what is on screen.
 */
export function isLateSnapshot(state: FeedState, snapshot: Snapshot): boolean {
	return state.syncedThrough !== null && snapshot.headSeq < state.syncedThrough;
}

/**
 * A snapshot. A late one (isLateSnapshot) changes nothing in the feed. Otherwise its
 * windows replace the held ones, a chapter list newer than the snapshot's is applied on top (the
 * push beat the snapshot), and the events above headSeq that arrived on the socket are placed
 * again. With the cursor reset to null, only `pending` counts as arrived: the old windows are
 * stale and may have a gap before the snapshot.
 */
export function applySnapshot(state: FeedState, snapshot: Snapshot): FeedState {
	if (isLateSnapshot(state, snapshot)) {
		return applyChapters(state, snapshot.chapters);
	}

	const loaded: FeedState = {
		chapters: snapshot.chapters.items,
		chaptersRevision: snapshot.chapters.revision,
		viewedChapter: snapshot.story?.chapterNumber ?? null,
		story: snapshot.story?.page ?? null,
		conversation: snapshot.conversation,
		pending: [],
		syncedThrough: snapshot.headSeq,
	};
	const current =
		state.chaptersRevision === null
			? loaded
			: applyChapters(loaded, { revision: state.chaptersRevision, items: state.chapters });

	const held =
		state.syncedThrough === null
			? state.pending
			: mergeEvents(state.pending, [
					...(state.story?.events ?? []),
					...(state.conversation?.events ?? []),
				]);
	return receiveEvents(
		current,
		held.filter((event) => event.seq > snapshot.headSeq),
	);
}

/** The `after` of GET /events: digits only, from 0 to a safe integer (T-02-05-05). */
export const seqQuerySchema = z
	.string()
	.regex(/^\d+$/)
	.transform(Number)
	.refine((seq) => Number.isSafeInteger(seq));

/**
 * Phase 2 D-27: one catch-up answer. `events` are the visible ones among the rows the server
 * looked at, and `scannedThrough` is the last row it looked at, visible or not (headSeq when none
 * is left): the cursor moves to it, so a run of hidden events never makes a client loop. The
 * lists carry their revisions and were read in the same synchronous call as the rows.
 */
export const catchUpPageSchema = z.object({
	events: tableEventSchema.array(),
	scannedThrough: z.number().int().nonnegative(),
	headSeq: z.number().int().nonnegative(),
	mySeatId: z.string(),
	seats: seatListSchema,
	chapters: chapterListSchema,
});

export type CatchUpPage = z.infer<typeof catchUpPageSchema>;

/**
 * What to do with a page asked with `after`, decided before it is applied. "reload" (read the
 * snapshot again, after beginReload): more than CATCH_UP_MAX_EVENTS missing on the first page
 * (Phase 2 D-33), a cursor the table never reached, or a page that moves nothing (which would be
 * asked forever). "done": the server looked at everything there is.
 */
export function catchUpStep(
	after: number,
	{ scannedThrough, headSeq }: Pick<CatchUpPage, "scannedThrough" | "headSeq">,
	isFirst: boolean,
): "more" | "done" | "reload" {
	if (after > headSeq) return "reload";
	if (isFirst && headSeq - after > CATCH_UP_MAX_EVENTS) return "reload";
	if (scannedThrough >= headSeq) return "done";
	return scannedThrough > after ? "more" : "reload";
}

/** Moves the cursor forward, never back. Without a snapshot there is no cursor to move. */
export function advanceCursor(state: FeedState, through: number): FeedState {
	if (state.syncedThrough === null || through <= state.syncedThrough) return state;
	return { ...state, syncedThrough: through };
}

/**
 * A catch-up page: the chapter list first (an older revision is ignored), so events of a session
 * that opened meanwhile have a window to go to; then the events; then the cursor. Events up to
 * the cursor are skipped: a snapshot applied while the page was on its way already covers them,
 * and adding them before its window would hide a gap. While a reload waits for its snapshot
 * (no cursor) the page is stale and changes nothing.
 */
export function applyCatchUp(state: FeedState, page: CatchUpPage): FeedState {
	const cursor = state.syncedThrough;
	if (cursor === null) return state;
	const missed = page.events.filter((event) => event.seq > cursor);
	return advanceCursor(
		receiveEvents(applyChapters(state, page.chapters), missed),
		page.scannedThrough,
	);
}

/**
 * Before a reload (Phase 2 D-33): forgets the cursor, the chapter revision and the events that
 * waited, so the next snapshot is applied whatever its headSeq and revision. The windows stay on
 * screen until then, and applySnapshot never merges them into the new ones (no cursor).
 */
export function beginReload(state: FeedState): FeedState {
	return { ...state, chaptersRevision: null, pending: [], syncedThrough: null };
}
