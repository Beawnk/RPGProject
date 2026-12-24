import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { HOLD_MS, HOLD_TOLERANCE_PX, MESSAGE_ACTION_SELECTOR } from "./messageAction";

/**
 * Press and hold with a finger or a pen: what a mouse gets by resting on a message (author,
 * 2026-12-24). `held` stays until something outside is pressed. A finger that moves is scrolling
 * and never holds (the browser sends pointercancel when the scroll starts). A mouse never holds.
 *
 * It only answers where there is an action to show: on any other message the browser keeps its own
 * long press, which selects the text to copy.
 */
export function useHold<T extends HTMLElement>() {
	const ref = useRef<T>(null);
	const [held, setHeld] = useState(false);
	/** The press that may become a hold: its timer and where it started. */
	const press = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number } | null>(null);
	/** The last press here was not a mouse, so the menu it may open is the browser's long press. */
	const byTouch = useRef(false);

	function cancel() {
		if (press.current) clearTimeout(press.current.timer);
		press.current = null;
	}
	useEffect(() => cancel, []);

	useEffect(() => {
		if (!held) return;
		const release = (event: Event) => {
			if (!ref.current?.contains(event.target as Node)) setHeld(false);
		};
		document.addEventListener("pointerdown", release);
		return () => document.removeEventListener("pointerdown", release);
	}, [held]);

	const hasAction = () => ref.current?.querySelector(MESSAGE_ACTION_SELECTOR) != null;

	return {
		held,
		holdProps: {
			ref,
			onPointerDown: (event: PointerEvent) => {
				cancel();
				byTouch.current = event.pointerType !== "mouse";
				if (!byTouch.current || !hasAction()) return;
				const timer = setTimeout(() => {
					press.current = null;
					setHeld(true);
				}, HOLD_MS);
				press.current = { timer, x: event.clientX, y: event.clientY };
			},
			onPointerMove: (event: PointerEvent) => {
				if (!press.current) return;
				const { x, y } = press.current;
				if (Math.hypot(event.clientX - x, event.clientY - y) > HOLD_TOLERANCE_PX) cancel();
			},
			onPointerUp: cancel,
			onPointerCancel: cancel,
			// The browser's own menu would open over the actions.
			onContextMenu: (event: MouseEvent) => {
				if (byTouch.current && hasAction()) event.preventDefault();
			},
		},
	};
}
