/**
 * UI-SPEC "Rolagem": the reader counts as "at the end" when within `threshold` px of it, so a
 * new message keeps following; further up, the position stays and "Novas mensagens" appears.
 */
export function isNearBottom(
	scrollTop: number,
	clientHeight: number,
	scrollHeight: number,
	threshold = 80,
): boolean {
	return scrollHeight - clientHeight - scrollTop <= threshold;
}

/** The faces of the floating button of a list: "Voltar para a resposta", "Novas mensagens", "Ir para o fim". */
export type FloatingFace = "back" | "new" | "end";

/**
 * UI-SPEC "Botão flutuante da lista": one button at a time, the first of these that holds (author
 * G). The way to the end shows when it is more than one height of the list away (`distance` and
 * `viewport`, in px), or when the list does not hold it yet (`reachesEnd` false).
 */
export function floatingButton({
	canReturn,
	hasNew,
	distance,
	viewport,
	reachesEnd,
}: {
	/** A jump left the reader away from the message that quoted. */
	canReturn: boolean;
	/** Somebody else wrote while the reader was away from the end. */
	hasNew: boolean;
	distance: number;
	viewport: number;
	reachesEnd: boolean;
}): FloatingFace | null {
	if (canReturn) return "back";
	if (hasNew) return "new";
	return !reachesEnd || distance > viewport ? "end" : null;
}

/**
 * Whether a scroll event came from the reader, by any means (wheel, finger, scrollbar, keyboard):
 * the list is more than 1px away from where the code last put it, or from where the reader last
 * was (`placed`). `maxTop` is the furthest it can go now: a list that got shorter is brought back
 * there by the browser, and nobody scrolled.
 */
export function movedByReader(scrollTop: number, placed: number, maxTop: number): boolean {
	return Math.abs(scrollTop - Math.min(placed, maxTop)) > 1;
}

/**
 * How "Novas mensagens" takes the reader to the end (author's ask of 2026-12-17): a smooth glide,
 * but an instant jump under prefers-reduced-motion (UI-SPEC "Movimento": no animation then).
 * "auto" is the instant jump here because the scroller has no CSS scroll-behavior (never add a
 * scroll-smooth class to it) and, unlike "instant", it is valid in every engine. Same rule as the
 * author's Utils/vue/BackToTop.vue.
 */
export function scrollBehaviorFor(prefersReducedMotion: boolean): ScrollBehavior {
	return prefersReducedMotion ? "auto" : "smooth";
}

/** UI-SPEC "Paginação": how close to an edge of the list the next page is asked for, in px. */
export const PAGE_EDGE_PX = 200;

/** `distance` is how much is left to scroll until that edge. */
export function isNearEdge(distance: number): boolean {
	return distance <= PAGE_EDGE_PX;
}

/**
 * The scrollTop that keeps a message where the reader sees it, whatever was added or taken away
 * above it. `anchorTop` is where the message is now inside the content, `offset` how far below the
 * top of the visible area it was.
 */
export function anchoredScrollTop(anchorTop: number, offset: number): number {
	return anchorTop - offset;
}
