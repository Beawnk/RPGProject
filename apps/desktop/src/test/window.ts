import { vi } from "vitest";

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
