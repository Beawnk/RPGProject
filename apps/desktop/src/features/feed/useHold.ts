import { useEffect, useRef, type MouseEvent, type PointerEvent } from "react";
import { HOLD_MS, HOLD_TOLERANCE_PX } from "./messageAction";

/**
 * Press and hold with a finger or a pen (Phase 2.1 D-12). A finger that moves is scrolling and
 * never holds (the browser sends pointercancel when the scroll starts). A mouse never holds.
 *
 * `onHold` is null where there is nothing to open: there the browser keeps its own long press,
 * which selects the text to copy. The same while a box of the element is being typed in.
 *
 * The click that the browser sends when the finger is released after a hold is thrown away, so a
 * hold that began on a button or a link never presses it.
 */
export function useHold<T extends HTMLElement>(onHold: (() => void) | null) {
	const ref = useRef<T>(null);
	/** The press that may become a hold: its timer and where it started. */
	const press = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number } | null>(null);
	/** The last press here was not a mouse, so the menu it may open is the browser's long press. */
	const byTouch = useRef(false);
	/** The finger of a hold has not been followed by another press or a key yet. */
	const held = useRef(false);

	function cancel() {
		if (press.current) clearTimeout(press.current.timer);
		press.current = null;
	}
	useEffect(() => cancel, []);

	const holds = () => onHold !== null && ref.current?.querySelector("textarea") === null;

	return {
		ref,
		onPointerDown: (event: PointerEvent) => {
			cancel();
			held.current = false;
			byTouch.current = event.pointerType !== "mouse";
			// React also brings here what is pressed in a dialog opened from inside the element.
			if (!ref.current?.contains(event.target as Node)) return;
			if (!byTouch.current || !holds()) return;
			const timer = setTimeout(() => {
				press.current = null;
				held.current = true;
				onHold!();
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
		onClickCapture: (event: MouseEvent) => {
			if (!held.current) return;
			held.current = false;
			event.preventDefault();
			event.stopPropagation();
		},
		onKeyDownCapture: () => {
			held.current = false;
		},
		// The browser's own menu would open over ours.
		onContextMenu: (event: MouseEvent) => {
			if (byTouch.current && holds()) event.preventDefault();
		},
	};
}
