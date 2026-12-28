import { ArrowDown } from "lucide-react";
import { useLayoutEffect, useRef, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { strings } from "@/strings";
import type { FloatingFace } from "./scroll";

const s = strings.feed;

const LABELS: Record<FloatingFace, string> = {
	back: s.backToAnswer,
	new: s.newMessages,
	end: s.goToEnd,
};

/**
 * UI-SPEC "Botão flutuante da lista": the one button over a list, centered above the composer, in
 * the face useFeedScroll chose. Only "Novas mensagens" is in the accent. Changing face is immediate;
 * the 150ms fade is of its entrance alone, and there is none under prefers-reduced-motion. Put it
 * after the list (`listRef`), which takes the focus when the button goes away with it.
 */
export function FloatingButton({
	face,
	listRef,
	onPress,
}: {
	face: FloatingFace;
	listRef: RefObject<HTMLElement | null>;
	onPress: () => void;
}) {
	const buttonRef = useRef<HTMLButtonElement>(null);

	// Runs before the button leaves the page, while it still has the focus.
	useLayoutEffect(() => {
		const button = buttonRef.current;
		const list = listRef.current;
		return () => {
			if (button && document.activeElement === button) list?.focus({ preventScroll: true });
		};
	}, [listRef]);

	return (
		<div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex justify-center">
			<Button
				ref={buttonRef}
				type="button"
				variant={face === "new" ? "default" : "secondary"}
				onClick={onPress}
				className="pointer-events-auto rounded-full shadow-md transition-none motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-150"
			>
				<ArrowDown aria-hidden="true" />
				{LABELS[face]}
			</Button>
		</div>
	);
}
