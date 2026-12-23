import { vi } from "vitest";

/** The window gains or loses the focus, or its tab is hidden (undo it with vi.restoreAllMocks). */
export function stubWindowFocus(focused: boolean, visibility: DocumentVisibilityState = "visible") {
	vi.spyOn(document, "hasFocus").mockReturnValue(focused);
	vi.spyOn(document, "visibilityState", "get").mockReturnValue(visibility);
	window.dispatchEvent(new Event(focused ? "focus" : "blur"));
	document.dispatchEvent(new Event("visibilitychange"));
}

/**
 * jsdom has no matchMedia, and useMediaQuery then reads as a wide window. This makes the window
 * narrower than 1024px for one test (undo it with vi.unstubAllGlobals).
 */
export function stubNarrowWindow(): void {
	vi.stubGlobal("matchMedia", (query: string) => ({
		matches: false,
		media: query,
		addEventListener: () => {},
		removeEventListener: () => {},
	}));
}
