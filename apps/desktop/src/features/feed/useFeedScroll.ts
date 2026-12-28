import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import {
	floatingButton,
	isNearBottom,
	movedByReader,
	scrollBehaviorFor,
	type FloatingFace,
} from "./scroll";

/**
 * UI-SPEC "Rolagem", shared by the story and the Conversa. Opens at the end; a new last row keeps
 * following while the reader is within 80px of the end or when it is the reader's own
 * (`ownLast`); otherwise the position stays and "Novas mensagens" is offered. `jumpToEnd` glides
 * to the end (instant under reduced motion) and in-between positions of that glide never count as
 * "scrolled up".
 *
 * `button` is the face of the floating button to show. It and `atBottom` are the only things about
 * the position kept as state, so scrolling draws the component again only when one of them changes.
 *
 * `lastRowKey` is the key of the last visible row (null when there is none). `opening` changes when
 * the whole list was loaded again (Phase 2 D-33): it goes to the end, like a list just opened.
 * `initial` "start" opens at the top instead (an old session, reread from its beginning).
 * While `reachesEnd` is false the list has more messages after its last row, so the next last row
 * is a page the reader asked for, not news: the position stays and nothing is announced.
 * With an edit open in the list (`editing`) somebody else's new row never moves it, not even from
 * the end: the box being typed in would run away. "Novas mensagens" tells instead.
 * `onReaderScroll` runs when the reader scrolls, by any means. Whoever moves the list by code uses
 * `placeAt`, so that is not taken for the reader, or `landAt` when it takes them to another message.
 * `canReturn`: that left a message to go back to, and the button offers it.
 */
export function useFeedScroll({
	lastRowKey,
	ownLast,
	opening,
	initial = "end",
	reachesEnd = true,
	editing = false,
	canReturn = false,
	onReaderScroll,
}: {
	lastRowKey: string | null;
	ownLast: boolean;
	opening: number;
	initial?: "start" | "end";
	reachesEnd?: boolean;
	editing?: boolean;
	canReturn?: boolean;
	onReaderScroll?: () => void;
}) {
	const scrollerRef = useRef<HTMLDivElement>(null);
	const [trackedKey, setTrackedKey] = useState(lastRowKey);
	const [trackedOpening, setTrackedOpening] = useState(opening);
	const [trackedReachesEnd, setTrackedReachesEnd] = useState(reachesEnd);
	/** The last row that came with a page: the view does not follow to it. */
	const [pagedKey, setPagedKey] = useState<string | null>(null);
	/** Whether the reader was within 80px of the end at the last scroll (before new rows). */
	const [atBottom, setAtBottom] = useState(initial === "end");
	const [hasNew, setHasNew] = useState(false);
	const [button, setButton] = useState<FloatingFace | null>(null);
	const followKey = `${opening}:${lastRowKey ?? ""}`;
	/**
	 * The last row the view already followed to the end (undefined until the first follow). A list
	 * that opens at its start has nothing to follow yet.
	 */
	const followedKeyRef = useRef(initial === "start" ? followKey : undefined);
	/** A smooth glide from the button is in flight: its in-between frames are not the reader's. */
	const glidingRef = useRef(false);
	/** Where the code last put the list, or the reader last left it (movedByReader). */
	const placedRef = useRef(0);

	// New rows arrived: decide here, during render, from the position before they were added.
	if (reachesEnd !== trackedReachesEnd) setTrackedReachesEnd(reachesEnd);
	if (opening !== trackedOpening) {
		setTrackedOpening(opening);
		setTrackedKey(lastRowKey);
		setAtBottom(true);
		setHasNew(false);
	} else if (lastRowKey !== trackedKey) {
		setTrackedKey(lastRowKey);
		if (trackedReachesEnd) {
			const held = editing && !ownLast;
			setHasNew(trackedKey !== null && !ownLast && (held || !atBottom));
			if (held) setAtBottom(false);
		} else {
			// The end moved away from the reader; the effect below measures by how much.
			setPagedKey(followKey);
			setAtBottom(false);
		}
	}

	// Follow to the end on open and whenever the decision above was to follow. Skipped for a row
	// already followed, so the run caused by the button hiding never cancels its glide.
	useLayoutEffect(() => {
		const scroller = scrollerRef.current;
		if (hasNew || !scroller || followedKeyRef.current === followKey) return;
		followedKeyRef.current = followKey;
		if (pagedKey === followKey) return;
		glidingRef.current = false;
		scroller.scrollTop = scroller.scrollHeight;
		placedRef.current = scroller.scrollTop;
	}, [followKey, hasNew, pagedKey]);

	const readPosition = useEffectEvent(handleScroll);
	// A list opened at its start, or the page that entered after it, may fit whole on the screen: its
	// reader is already at the end, and no scroll event says so.
	useEffect(() => {
		if (initial === "end") return;
		const frame = requestAnimationFrame(() => readPosition());
		return () => cancelAnimationFrame(frame);
	}, [initial, pagedKey]);

	// What was drawn may have moved the end away, and so may a list that changed size: no scroll event
	// says either. After the paint, when whoever keeps the reading position has already put it back.
	const choose = useEffectEvent(() => chooseButton(hasNew));
	useEffect(() => choose());
	useEffect(() => {
		const scroller = scrollerRef.current;
		if (!scroller) return;
		const observer = new ResizeObserver(() => choose());
		observer.observe(scroller);
		return () => observer.disconnect();
	}, []);

	function chooseButton(news: boolean) {
		const scroller = scrollerRef.current;
		if (!scroller) return;
		const { scrollTop, clientHeight, scrollHeight } = scroller;
		const face = floatingButton({
			canReturn,
			hasNew: news,
			distance: scrollHeight - clientHeight - scrollTop,
			viewport: clientHeight,
			reachesEnd,
		});
		// On the way to the end there is nothing to offer, unless something arrived meanwhile.
		setButton(glidingRef.current && !news ? null : face);
	}

	function handleScroll() {
		const scroller = scrollerRef.current;
		if (!scroller) return;
		const { scrollTop, clientHeight, scrollHeight } = scroller;
		const near = isNearBottom(scrollTop, clientHeight, scrollHeight);
		if (glidingRef.current) {
			placedRef.current = scrollTop;
			if (!near) return;
			glidingRef.current = false;
		} else if (movedByReader(scrollTop, placedRef.current, scrollHeight - clientHeight)) {
			placedRef.current = scrollTop;
			onReaderScroll?.();
		}
		setAtBottom(near);
		if (near) setHasNew(false);
		chooseButton(hasNew && !near);
	}

	/** The glide ended (possibly away from the end): read the final position. */
	function handleScrollEnd() {
		glidingRef.current = false;
		handleScroll();
	}

	/** The reader took over mid-glide: their own scrolling counts again at once. */
	function handleReaderScroll() {
		glidingRef.current = false;
	}

	function jumpToEnd() {
		const scroller = scrollerRef.current;
		if (scroller) {
			// Read at click time, so a change in the OS setting applies without a reload.
			const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
			const behavior = scrollBehaviorFor(reduce);
			const near = isNearBottom(scroller.scrollTop, scroller.clientHeight, scroller.scrollHeight);
			glidingRef.current = behavior === "smooth" && !near;
			scroller.scrollTo({ top: scroller.scrollHeight, behavior });
			placedRef.current = scroller.scrollTop;
		}
		followedKeyRef.current = followKey;
		setAtBottom(true);
		setHasNew(false);
		chooseButton(false);
	}

	/** Moves the list by code, for whoever keeps the reading position. */
	function placeAt(top: number) {
		const scroller = scrollerRef.current;
		if (!scroller) return;
		scroller.scrollTop = top;
		placedRef.current = scroller.scrollTop;
	}

	/** A jump to another message: a glide ends there, and the reader now is where it put them. */
	function landAt(top: number) {
		glidingRef.current = false;
		// The last row is no reason to leave the message reached, not even from close to the end.
		followedKeyRef.current = followKey;
		placeAt(top);
		handleScroll();
	}

	/** Older messages entered above during the glide and moved the end: it goes on to the new one. */
	function resumeGlide() {
		const scroller = scrollerRef.current;
		if (!scroller || !glidingRef.current) return;
		scroller.scrollTo({ top: scroller.scrollHeight, behavior: "smooth" });
	}

	return {
		scrollerRef,
		button,
		jumpToEnd,
		atBottom,
		placeAt,
		landAt,
		resumeGlide,
		scrollerProps: {
			onScroll: handleScroll,
			onScrollEnd: handleScrollEnd,
			onWheel: handleReaderScroll,
			onTouchStart: handleReaderScroll,
		},
	};
}
