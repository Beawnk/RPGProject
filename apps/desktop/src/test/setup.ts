import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

afterEach(() => {
	cleanup();
	localStorage.clear();
});

// jsdom has no ResizeObserver; Radix positions Tooltip content with it (Popper). A no-op is
// enough for tests, which never assert on layout.
if (!("ResizeObserver" in globalThis)) {
	globalThis.ResizeObserver = class {
		observe() {}
		unobserve() {}
		disconnect() {}
	};
}
