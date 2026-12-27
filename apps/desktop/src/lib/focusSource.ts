/** The keys that move the focus, use the focused control or close what is over it. */
const NAVIGATION = new Set([
	"Tab",
	"ArrowUp",
	"ArrowDown",
	"ArrowLeft",
	"ArrowRight",
	"Home",
	"End",
	"PageUp",
	"PageDown",
	"Escape",
	"Enter",
	" ",
]);

/**
 * Tells index.css, by `data-focus="pointer"` on `html`, that the person is using the mouse or the
 * touch. The browser alone turns `:focus-visible` on for the last control clicked as soon as any
 * key goes down, even the Shift of a screenshot (G-02.2-8b). Only a key that navigates takes the
 * mark away, so who uses the keyboard always sees where the focus is. It listens before the
 * components, because some of them keep a key to themselves.
 */
export function installFocusSource(): () => void {
	const html = document.documentElement;
	const byPointer = () => {
		html.dataset.focus = "pointer";
	};
	const byKey = (event: KeyboardEvent) => {
		if (event.altKey || event.ctrlKey || event.metaKey || !NAVIGATION.has(event.key)) return;
		delete html.dataset.focus;
	};
	window.addEventListener("pointerdown", byPointer, true);
	window.addEventListener("keydown", byKey, true);
	return () => {
		window.removeEventListener("pointerdown", byPointer, true);
		window.removeEventListener("keydown", byKey, true);
		delete html.dataset.focus;
	};
}
