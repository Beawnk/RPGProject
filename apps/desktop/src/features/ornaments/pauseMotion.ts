import type { Platform } from "@/platform";

/**
 * Stops the ornaments while nobody can see the window; they go on from where they were when it is
 * back (Phase 2.2 UI-SPEC, "Estados"). One attribute on `html`, read by one rule of ornaments.css.
 */
export function installMotionPause(source: Pick<Platform, "watchHidden">): () => void {
	const html = document.documentElement;
	return source.watchHidden((hidden) => {
		if (hidden) html.dataset.motion = "paused";
		else delete html.dataset.motion;
	});
}
