import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { ROW_ATTRIBUTE } from "./useFeedPaging";

/** UI-SPEC "Ver": how long the message reached stays highlighted. */
export const HIGHLIGHT_MS = 2000;

/**
 * "Ver" of the GM's "História": a list that mounts with a message to reach scrolls it to the top,
 * focuses it and highlights it for 2 s. `seq` counts only at mount; `onReached` tells that it was
 * done, so nothing jumps there again. Call it between useFeedScroll (which first goes to the end)
 * and useFeedPaging (which then reads the reading position from where this left it).
 */
export function useJumpToMessage(
	scrollerRef: RefObject<HTMLElement | null>,
	seq: number | null,
	onReached?: () => void,
): { target: number | null; lit: boolean } {
	const [target] = useState(seq);
	const [lit, setLit] = useState(seq !== null);
	const reachedRef = useRef(false);

	useLayoutEffect(() => {
		const scroller = scrollerRef.current;
		if (target === null || reachedRef.current || !scroller) return;
		const row = scroller.querySelector<HTMLElement>(`[${ROW_ATTRIBUTE}="event-${target}"]`);
		if (!row) return;
		reachedRef.current = true;
		scroller.scrollTop += row.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
		row.focus({ preventScroll: true });
		onReached?.();
	});

	useEffect(() => {
		if (!lit) return;
		const timer = setTimeout(() => setLit(false), HIGHLIGHT_MS);
		return () => clearTimeout(timer);
	}, [lit]);

	return { target, lit };
}
