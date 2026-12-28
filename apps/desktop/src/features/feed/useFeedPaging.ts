import { isEdit, type Channel, type PageDirection } from "@rpg/core";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, type RefObject } from "react";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { listOpening, loadPage } from "@/store/tableSlice";
import { anchoredScrollTop, isNearEdge } from "./scroll";

/** Goes on the element of each message, with its row key: the marks the reading position uses. */
export const ROW_ATTRIBUTE = "data-feed-row";

/** The message the reader is on, and how far its top is from the top of the scroller. */
type Anchor = { key: string; offset: number };

/** The first message with a part in sight. Day dividers move between pages, so they never count. */
function readAnchor(scroller: HTMLElement): Anchor | null {
	const top = scroller.getBoundingClientRect().top;
	for (const row of scroller.querySelectorAll(`[${ROW_ATTRIBUTE}]`)) {
		const box = row.getBoundingClientRect();
		if (box.bottom > top) {
			return { key: row.getAttribute(ROW_ATTRIBUTE) ?? "", offset: box.top - top };
		}
	}
	return null;
}

/** The scrollTop that puts that message back where it was, or null when it is not there any more. */
function anchorPosition(scroller: HTMLElement, { key, offset }: Anchor): number | null {
	const row = scroller.querySelector(`[${ROW_ATTRIBUTE}="${key}"]`);
	if (!row) return null;
	const top = row.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
	return anchoredScrollTop(top + scroller.scrollTop, offset);
}

/**
 * UI-SPEC "Paginação", shared by the story and the Conversa: asks for the messages next to the
 * window when the reader gets near that edge, one request per edge at a time, and keeps the line
 * being read in place when something appears or goes away above it. A window shorter than the
 * screen is near its edges without any scrolling, so it goes on asking until it fills it. Call it
 * after useFeedScroll, whose decisions about the end come first; `placeAt` and `resumeGlide` come from
 * there.
 */
export function useFeedPaging({
	scrollerRef,
	channel,
	placeAt,
	resumeGlide,
}: {
	scrollerRef: RefObject<HTMLElement | null>;
	channel: Channel;
	placeAt: (top: number) => void;
	resumeGlide: () => void;
}) {
	const dispatch = useAppDispatch();
	const { tableId, feed, paging } = useAppSelector((state) => state.table);
	const opening = useAppSelector((state) => listOpening(state.table, channel));
	const window = channel === "story" ? feed.story : feed.conversation;
	const older = paging[channel].older;
	/** Only a session opened at its beginning grows this way. */
	const newer = channel === "story" ? paging.story.newer : "idle";
	const anchorRef = useRef<Anchor | null>(null);
	/**
	 * What can change the height above the line being read, as of the last commit: the edges, and an
	 * edit, which gives another size to a message already there (FEED-05).
	 */
	const lastEdit = window?.events.filter(isEdit).at(-1)?.seq ?? "";
	const above = `${window?.beforeCursor ?? ""}:${older}:${lastEdit}`;
	const drawnRef = useRef({ above, opening });

	// A list opened again (`opening`) went to its end: there is no position to keep.
	useLayoutEffect(() => {
		const scroller = scrollerRef.current;
		if (!scroller) return;
		const drawn = drawnRef.current;
		drawnRef.current = { above, opening };
		if (drawn.above !== above && drawn.opening === opening && anchorRef.current) {
			const top = anchorPosition(scroller, anchorRef.current);
			if (top !== null) placeAt(top);
			resumeGlide();
		}
		anchorRef.current = readAnchor(scroller);
	});

	function load(direction: PageDirection) {
		if (tableId === null) return;
		const chapterNumber = channel === "story" ? feed.viewedChapter : null;
		void dispatch(loadPage({ tableId, channel, chapterNumber, direction }));
	}

	/** Asks for what is missing near the reader; a failed edge waits for "Tentar de novo". */
	function askNearEdges() {
		const scroller = scrollerRef.current;
		if (!scroller || !window) return;
		const { scrollTop, clientHeight, scrollHeight } = scroller;
		if (older === "idle" && window.hasMoreBefore && isNearEdge(scrollTop)) load("older");
		const below = scrollHeight - clientHeight - scrollTop;
		if (newer === "idle" && window.hasMoreAfter && isNearEdge(below)) load("newer");
	}

	function handleScroll() {
		readAnchorAgain();
		askNearEdges();
	}

	// No scroll event says that a list is short, that it is still short after a page, or that the
	// screen grew.
	const ask = useEffectEvent(askNearEdges);
	useEffect(() => ask(), [window?.beforeCursor, window?.afterCursor, older, newer]);
	useEffect(() => {
		const scroller = scrollerRef.current;
		if (!scroller) return;
		const observer = new ResizeObserver(() => ask());
		observer.observe(scroller);
		return () => observer.disconnect();
	}, [scrollerRef]);

	/** A jump placed the list after this hook did: the line to keep in place is another one. */
	function readAnchorAgain() {
		if (scrollerRef.current) anchorRef.current = readAnchor(scrollerRef.current);
	}

	/** "Tentar de novo" goes away with the click, so the focus stays on the list. */
	function retry(direction: PageDirection) {
		scrollerRef.current?.focus({ preventScroll: true });
		load(direction);
	}

	return {
		older,
		newer,
		handleScroll,
		readAnchorAgain,
		retryOlder: () => retry("older"),
		retryNewer: () => retry("newer"),
	};
}
