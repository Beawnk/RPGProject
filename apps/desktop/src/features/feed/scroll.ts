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
