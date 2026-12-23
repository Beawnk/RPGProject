import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { isNearBottom, scrollBehaviorFor } from "./scroll";

/**
 * UI-SPEC "Rolagem", shared by the story and the Conversa. Opens at the end; a new last row keeps
 * following while the reader is within 80px of the end or when it is the reader's own
 * (`ownLast`); otherwise the position stays and `showNew` asks for "Novas mensagens". The button
 * glides to the end (instant under reduced motion) and in-between positions of that glide never
 * count as "scrolled up".
 *
 * `lastRowKey` is the key of the last visible row (null when there is none). `opening` changes when
 * the whole list was loaded again (Phase 2 D-33): it goes to the end, like a list just opened.
 * `initial` "start" opens at the top instead (an old session, reread from its beginning).
 * While `reachesEnd` is false the list has more messages after its last row, so the next last row
 * is a page the reader asked for, not news: the position stays and nothing is announced.
 * With an edit open in the list (`editing`) somebody else's new row never moves it, not even from
 * the end: the box being typed in would run away. "Novas mensagens" tells instead.
 */
export function useFeedScroll({
	lastRowKey,
	ownLast,
	opening,
	initial = "end",
	reachesEnd = true,
	editing = false,
}: {
	lastRowKey: string | null;
	ownLast: boolean;
	opening: number;
	initial?: "start" | "end";
	reachesEnd?: boolean;
	editing?: boolean;
}) {
	const scrollerRef = useRef<HTMLDivElement>(null);
	const [trackedKey, setTrackedKey] = useState(lastRowKey);
	const [trackedOpening, setTrackedOpening] = useState(opening);
	const [trackedReachesEnd, setTrackedReachesEnd] = useState(reachesEnd);
	/** The last row that came with a page: the view does not follow to it. */
	const [pagedKey, setPagedKey] = useState<string | null>(null);
	/** Whether the reader was within 80px of the end at the last scroll (before new rows). */
	const [atBottom, setAtBottom] = useState(initial === "end");
	const [showNew, setShowNew] = useState(false);
	const followKey = `${opening}:${lastRowKey ?? ""}`;
	/**
	 * The last row the view already followed to the end (undefined until the first follow). A list
	 * that opens at its start has nothing to follow yet.
	 */
	const followedKeyRef = useRef(initial === "start" ? followKey : undefined);
	/** A smooth glide from the button is in flight: its in-between frames are not the reader's. */
	const glidingRef = useRef(false);

	// New rows arrived: decide here, during render, from the position before they were added.
	if (reachesEnd !== trackedReachesEnd) setTrackedReachesEnd(reachesEnd);
	if (opening !== trackedOpening) {
		setTrackedOpening(opening);
		setTrackedKey(lastRowKey);
		setAtBottom(true);
		setShowNew(false);
	} else if (lastRowKey !== trackedKey) {
		setTrackedKey(lastRowKey);
		if (trackedReachesEnd) {
			const held = editing && !ownLast;
			setShowNew(trackedKey !== null && !ownLast && (held || !atBottom));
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
		if (showNew || !scroller || followedKeyRef.current === followKey) return;
		followedKeyRef.current = followKey;
		if (pagedKey === followKey) return;
		glidingRef.current = false;
		scroller.scrollTop = scroller.scrollHeight;
	}, [followKey, showNew, pagedKey]);

	const readPosition = useEffectEvent(handleScroll);
	// A list opened at its start, or the page that entered after it, may fit whole on the screen: its
	// reader is already at the end, and no scroll event says so.
	useEffect(() => {
		if (initial === "end") return;
		const frame = requestAnimationFrame(() => readPosition());
		return () => cancelAnimationFrame(frame);
	}, [initial, pagedKey]);

	function handleScroll() {
		const scroller = scrollerRef.current;
		if (!scroller) return;
		const near = isNearBottom(scroller.scrollTop, scroller.clientHeight, scroller.scrollHeight);
		if (glidingRef.current) {
			if (!near) return;
			glidingRef.current = false;
		}
		setAtBottom(near);
		if (near) setShowNew(false);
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
		}
		followedKeyRef.current = followKey;
		setAtBottom(true);
		setShowNew(false);
	}

	/** Older messages entered above during the glide and moved the end: it goes on to the new one. */
	function resumeGlide() {
		const scroller = scrollerRef.current;
		if (!scroller || !glidingRef.current) return;
		scroller.scrollTo({ top: scroller.scrollHeight, behavior: "smooth" });
	}

	return {
		scrollerRef,
		showNew,
		jumpToEnd,
		atBottom,
		resumeGlide,
		scrollerProps: {
			onScroll: handleScroll,
			onScrollEnd: handleScrollEnd,
			onWheel: handleReaderScroll,
			onTouchStart: handleReaderScroll,
		},
	};
}
