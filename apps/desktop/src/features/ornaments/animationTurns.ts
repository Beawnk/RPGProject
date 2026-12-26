/**
 * React listens to every event it knows, on its root and on the container of each portal. With one
 * listener of `animationiteration` anywhere in the page, the browser wakes the main thread at each
 * turn of each animation to send it: with the ornaments on, about 25 style updates per second with
 * nobody touching the app (plan 02.2-09, `ui-measure.mjs perf`). Nothing here uses the event.
 *
 * Call it before the first render, with the root and where portals go (`document.body`).
 */
export function ignoreAnimationTurns(...containers: HTMLElement[]): void {
	for (const container of containers) {
		const listen = container.addEventListener;
		container.addEventListener = (
			type: string,
			listener: EventListenerOrEventListenerObject,
			options?: boolean | AddEventListenerOptions,
		) => {
			// React may ask for it with the old prefix (webkitAnimationIteration).
			if (!/animationiteration$/i.test(type)) listen.call(container, type, listener, options);
		};
	}
}
