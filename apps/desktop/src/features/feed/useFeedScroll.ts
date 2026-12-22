import { useLayoutEffect, useRef, useState } from "react";
import { isNearBottom, scrollBehaviorFor } from "./scroll";

/**
 * UI-SPEC "Rolagem", shared by the story and the Conversa. Opens at the end; a new last row keeps
 * following while the reader is within 80px of the end or when it is the reader's own
 * (`ownLast`); otherwise the position stays and `showNew` asks for "Novas mensagens". The button
 * glides to the end (instant under reduced motion) and in-between positions of that glide never
 * count as "scrolled up".
 *
 * `lastRowKey` is the key of the last visible row (null when there is none).
 */
export function useFeedScroll({
	lastRowKey,
	ownLast,
}: {
	lastRowKey: string | null;
	ownLast: boolean;
}) {
	const scrollerRef = useRef<HTMLDivElement>(null);
	const [trackedKey, setTrackedKey] = useState(lastRowKey);
	/** Whether the reader was within 80px of the end at the last scroll (before new rows). */
	const [atBottom, setAtBottom] = useState(true);
	const [showNew, setShowNew] = useState(false);
	/** The last row the view already followed to the end (undefined until the first follow). */
	const followedKeyRef = useRef<string | null | undefined>(undefined);
	/** A smooth glide from the button is in flight: its in-between frames are not the reader's. */
	const glidingRef = useRef(false);

	// New rows arrived: decide here, during render, from the position before they were added.
	if (lastRowKey !== trackedKey) {
		setTrackedKey(lastRowKey);
		setShowNew(trackedKey !== null && !atBottom && !ownLast);
	}

	// Follow to the end on open and whenever the decision above was to follow. Skipped for a row
	// already followed, so the run caused by the button hiding never cancels its glide.
	useLayoutEffect(() => {
		const scroller = scrollerRef.current;
		if (showNew || !scroller || followedKeyRef.current === lastRowKey) return;
		followedKeyRef.current = lastRowKey;
		glidingRef.current = false;
		scroller.scrollTop = scroller.scrollHeight;
	}, [lastRowKey, showNew]);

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
		followedKeyRef.current = lastRowKey;
		setAtBottom(true);
		setShowNew(false);
	}

	return {
		scrollerRef,
		showNew,
		jumpToEnd,
		atBottom,
		scrollerProps: {
			onScroll: handleScroll,
			onScrollEnd: handleScrollEnd,
			onWheel: handleReaderScroll,
			onTouchStart: handleReaderScroll,
		},
	};
}
