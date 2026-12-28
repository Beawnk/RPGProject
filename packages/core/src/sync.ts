import { z } from "./zod";
import { chapterListSchema, chapterToShow, type Chapter, type ChapterList } from "./chapters";
import { dropOldEdits, isEdit } from "./edits";
import {
	conversationReadFields,
	mergeEvents,
	tableEventSchema,
	type FeedPage,
	type Snapshot,
	type TableEvent,
} from "./events";
import { CATCH_UP_MAX_EVENTS } from "./limits";
import type { Channel } from "./messages";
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
	/**
	 * Where the reader starts in that window. "start" only for a closed chapter somebody chose
	 * (requestChapter): whoever goes back to an old session rereads it from the beginning, until
	 * they go to its end (storyEndLoaded).
	 */
	openedFrom: "start" | "end";
	/** Window of the events with no chapter (the Conversa). */
	conversation: FeedPage | null;
	/** Events held until the snapshot, their chapter, their window or (an edit) their message arrives. */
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
	openedFrom: "end",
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

/** Merges by seq and keeps only the newest edit of each message, like a page of the server does. */
function merged(current: readonly TableEvent[], incoming: readonly TableEvent[]): TableEvent[] {
	return dropOldEdits(mergeEvents(current, incoming));
}

/**
 * Appends to a window, or null when the events have to wait: the window is not loaded, or it
 * does not reach the end, and appending would hide the gap (RESEARCH Pitfall 3). For the same
 * reason, what comes from before a window that has more before it is left for its own page.
 */
function appended(window: FeedPage | null, events: readonly TableEvent[]): FeedPage | null {
	if (window === null || window.hasMoreAfter) return null;
	const first = window.hasMoreBefore ? (window.beforeCursor ?? 0) : 0;
	const fitting = events.filter((event) => event.seq >= first);
	return { ...window, events: merged(window.events, fitting) };
}

/** Puts in a window the edits of the messages it holds; answers it with the edits left over. */
function placeEdits(
	window: FeedPage | null,
	edits: readonly TableEvent[],
): [FeedPage | null, readonly TableEvent[]] {
	const seqs = new Set(window?.events.map((event) => event.seq));
	const fits = ({ targetSeq }: TableEvent) => targetSeq !== null && seqs.has(targetSeq);
	const fitting = edits.filter(fits);
	if (window === null || fitting.length === 0) return [window, edits];
	return [
		{ ...window, events: merged(window.events, fitting) },
		edits.filter((edit) => !fits(edit)),
	];
}

/**
 * Live events. Before the first snapshot all of them wait. After it, each one goes to the
 * Conversa, to the chapter on screen, or waits for a chapter the client does not know yet;
 * events of another known chapter are dropped, because they load when that chapter is opened.
 *
 * An edit follows its message instead of the end of the window: it goes where the message is, and
 * waits while the message is not there (its page may be on the way, read before the edit). The
 * ones that wait are looked at again whenever something arrives.
 */
export function receiveEvents(state: FeedState, events: readonly TableEvent[]): FeedState {
	if (events.length === 0) return state;
	if (state.syncedThrough === null) {
		return { ...state, pending: merged(state.pending, events) };
	}

	const known = new Set(state.chapters.map((chapter) => chapter.number));
	const forStory: TableEvent[] = [];
	const forConversation: TableEvent[] = [];
	const waiting: TableEvent[] = [];
	for (const event of events) {
		if (isEdit(event)) continue;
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
	// After the messages, because the two can come together, in any order.
	const edits = [...state.pending, ...events].filter(isEdit);
	const [story, notInStory] = placeEdits(next.story, edits);
	const [conversation, left] = placeEdits(next.conversation, notInStory);
	next.story = story;
	next.conversation = conversation;
	for (const edit of left) {
		const number = edit.chapterNumber;
		if (number === null || number === state.viewedChapter || !known.has(number)) waiting.push(edit);
	}
	next.pending = merged(
		state.pending.filter((event) => !isEdit(event)),
		waiting,
	);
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
		next.openedFrom = "end";
	}
	return receiveEvents({ ...next, pending: [] }, state.pending);
}

/**
 * Phase 2 D-13: the person chose a chapter (or its messages are missing and have to be read). It
 * goes on screen with no window yet; its live events wait in `pending` until chapterLoaded, and
 * those of the other known chapters are dropped, because each chapter loads when it is opened.
 */
export function requestChapter(state: FeedState, number: number): FeedState {
	const chapter = state.chapters.find((item) => item.number === number);
	if (!chapter) return state;
	return receiveEvents(
		{
			...state,
			viewedChapter: number,
			story: null,
			openedFrom: chapter.closedAt === null ? "end" : "start",
			pending: [],
		},
		state.pending,
	);
}

/**
 * The page asked for by requestChapter. Ignored when another chapter is on screen, or when a
 * snapshot already filled the window. The events that waited follow it when it reaches the end of
 * the chapter; otherwise they go on waiting.
 */
export function chapterLoaded(state: FeedState, number: number, page: FeedPage): FeedState {
	if (state.viewedChapter !== number || state.story !== null) return state;
	return receiveEvents({ ...state, story: page, pending: [] }, state.pending);
}

/**
 * Phase 2.1 "Ir para o fim": the last page of the chapter takes the place of a window that did not
 * reach it, without what is in between, which loads again going up. Ignored when another chapter is
 * on screen or its window is missing.
 *
 * Nothing that arrived while the page was on its way is lost: what waited follows it, and so does
 * what the old window took in meanwhile, which waits nowhere else: the edits of its messages and,
 * when a newer page made it reach the end first, the live messages after this page.
 */
export function storyEndLoaded(state: FeedState, number: number, page: FeedPage): FeedState {
	const old = state.story;
	if (state.viewedChapter !== number || old === null) return state;
	const pageEnd = page.afterCursor ?? 0;
	const kept = old.events.filter(
		(event) => isEdit(event) || (!old.hasMoreAfter && event.seq > pageEnd),
	);
	return receiveEvents({ ...state, story: page, openedFrom: "end", pending: [] }, [
		...state.pending,
		...kept,
	]);
}

/** The two sides a window grows on. */
export type PageDirection = "older" | "newer";

/** The window of a channel, or null when it is not loaded or belongs to another chapter. */
function windowOf(
	state: FeedState,
	channel: Channel,
	chapterNumber: number | null,
): FeedPage | null {
	if (channel === "conversation") return state.conversation;
	return chapterNumber === state.viewedChapter ? state.story : null;
}

/**
 * The seq to ask the next page of a window with, or null when there is nothing to ask: the window
 * is not on screen, or it already reaches that side.
 */
export function pageCursor(
	state: FeedState,
	channel: Channel,
	chapterNumber: number | null,
	direction: PageDirection,
): number | null {
	const window = windowOf(state, channel, chapterNumber);
	if (window === null) return null;
	if (direction === "older") return window.hasMoreBefore ? window.beforeCursor : null;
	return window.hasMoreAfter ? window.afterCursor : null;
}

/**
 * Phase 2 D-13: the page right before a window (asked with its pageCursor). Changes nothing when
 * that window is no longer on screen. The sync cursor stays: old rows say nothing about new ones.
 * An edit that waited for one of these messages, newer than the page itself, finds it here.
 */
export function applyOlderPage(
	state: FeedState,
	channel: Channel,
	chapterNumber: number | null,
	page: FeedPage,
): FeedState {
	const window = windowOf(state, channel, chapterNumber);
	if (window === null || !window.hasMoreBefore) return state;
	const grown: FeedPage = {
		...window,
		events: merged(window.events, page.events),
		hasMoreBefore: page.hasMoreBefore,
		beforeCursor: page.beforeCursor ?? window.beforeCursor,
	};
	const next = channel === "story" ? { ...state, story: grown } : { ...state, conversation: grown };
	return receiveEvents({ ...next, pending: [] }, state.pending);
}

/**
 * Phase 2 D-13: the page right after the window of a session read from its beginning. The live
 * events that waited follow it once the window reaches the end of the session, and go on waiting
 * until then, so nothing is ever drawn out of order (RESEARCH Pitfall 3).
 */
export function applyNewerPage(
	state: FeedState,
	chapterNumber: number | null,
	page: FeedPage,
): FeedState {
	const window = windowOf(state, "story", chapterNumber);
	if (window === null || !window.hasMoreAfter) return state;
	const story: FeedPage = {
		...window,
		events: merged(window.events, page.events),
		hasMoreAfter: page.hasMoreAfter,
		afterCursor: page.afterCursor ?? window.afterCursor,
	};
	return receiveEvents({ ...state, story, pending: [] }, state.pending);
}

/**
 * A snapshot, which counts for the feed only while there is no cursor: on the first opening and
 * after beginReload. Its windows are the feed, a chapter list newer than its own (the push beat
 * it) is applied on top, and the events above headSeq that waited in `pending` are placed. The
 * windows held before a reload are stale and may have a gap before the snapshot, so they go.
 *
 * With a cursor, a second read of the table brings nothing but a newer chapter list. Replacing
 * the windows would hide a live message for good: requestChapter drops events counting on the
 * page it asked for, and that page would be ignored. The catch-up from the cursor brings
 * whatever is missing (WR-01).
 */
export function applySnapshot(state: FeedState, snapshot: Snapshot): FeedState {
	if (state.syncedThrough !== null) return applyChapters(state, snapshot.chapters);

	const loaded: FeedState = {
		chapters: snapshot.chapters.items,
		chaptersRevision: snapshot.chapters.revision,
		viewedChapter: snapshot.story?.chapterNumber ?? null,
		story: snapshot.story?.page ?? null,
		openedFrom: "end",
		conversation: snapshot.conversation,
		pending: [],
		syncedThrough: snapshot.headSeq,
	};
	const current =
		state.chaptersRevision === null
			? loaded
			: applyChapters(loaded, { revision: state.chaptersRevision, items: state.chapters });
	return receiveEvents(
		current,
		state.pending.filter((event) => event.seq > snapshot.headSeq),
	);
}

/** A seq written in a query or a path: digits only, from 0 to a safe integer (T-02-05-05, T-02-08-03). */
export const seqQuerySchema = z
	.string()
	.regex(/^\d+$/)
	.transform(Number)
	.refine((seq) => Number.isSafeInteger(seq));

/**
 * Query of GET /chapters/:number/events: nothing for the end of the chapter, `from=start` for its
 * beginning, `before` or `after` a seq for the page next to it. One of them at most. Strict, so a
 * misspelled query is refused instead of answered with another page.
 */
export const pageQuerySchema = z
	.object({
		before: seqQuerySchema.optional(),
		after: seqQuerySchema.optional(),
		from: z.literal("start").optional(),
	})
	.strict()
	.refine((query) => Object.values(query).filter((value) => value !== undefined).length <= 1);
export type PageQuery = z.infer<typeof pageQuerySchema>;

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
	...conversationReadFields,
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
 * the cursor are skipped: a reload finished while the page was on its way already covers them,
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
