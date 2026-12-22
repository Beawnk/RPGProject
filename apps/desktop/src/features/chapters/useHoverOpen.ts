import { useEffect, useRef, useState, type PointerEvent } from "react";

/**
 * Something that opens while the mouse rests on it, and also by a command (click, touch or
 * keyboard). The delays keep a mouse that only passes by from flashing it. Opened by a command, it
 * does not close because the mouse left. Put `hoverProps` on the element that holds both the
 * thing the mouse rests on and what opens. Touch and pen never count as hover: they press.
 */
export function useHoverOpen({ openDelay, closeDelay }: { openDelay: number; closeDelay: number }) {
	const [openedBy, setOpenedBy] = useState<"hover" | "command" | null>(null);
	/** The one delay running: to open or to close, never both. */
	const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	useEffect(() => () => clearTimeout(timer.current), []);

	function set(next: "command" | null) {
		clearTimeout(timer.current);
		setOpenedBy(next);
	}

	return {
		openedBy,
		/** Opens at once, or keeps open for good what the mouse had opened. */
		openByCommand: () => set("command"),
		close: () => set(null),
		hoverProps: {
			onPointerEnter: (event: PointerEvent) => {
				if (event.pointerType !== "mouse") return;
				clearTimeout(timer.current);
				if (openedBy === null) timer.current = setTimeout(() => setOpenedBy("hover"), openDelay);
			},
			onPointerLeave: (event: PointerEvent) => {
				if (event.pointerType !== "mouse") return;
				clearTimeout(timer.current);
				if (openedBy === "hover") timer.current = setTimeout(() => setOpenedBy(null), closeDelay);
			},
		},
	};
}
