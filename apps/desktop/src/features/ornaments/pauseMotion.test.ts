import { afterEach, describe, expect, it, vi } from "vitest";
import { browserPlatform } from "@/platform/browser";
import { stubWindowFocus } from "@/test/window";
import { installMotionPause } from "./pauseMotion";

const html = document.documentElement;

describe("installMotionPause (Phase 2.2 UI-SPEC, Estados)", () => {
	afterEach(() => {
		vi.restoreAllMocks();
		html.removeAttribute("data-motion");
	});

	it("writes the attribute of ornaments.css while hidden, and removes it after", () => {
		let report!: (hidden: boolean) => void;
		const stop = vi.fn();
		const cleanup = installMotionPause({
			watchHidden: (onChange) => {
				report = onChange;
				return stop;
			},
		});
		report(true);
		expect(html).toHaveAttribute("data-motion", "paused");
		report(false);
		expect(html).not.toHaveAttribute("data-motion");
		cleanup();
		expect(stop).toHaveBeenCalledTimes(1);
	});

	it("starts paused in a tab that is already hidden", () => {
		stubWindowFocus(false, "hidden");
		const cleanup = installMotionPause(browserPlatform);
		expect(html).toHaveAttribute("data-motion", "paused");
		stubWindowFocus(true, "visible");
		expect(html).not.toHaveAttribute("data-motion");
		cleanup();
	});

	it("does not pause a visible window that is behind another one", () => {
		const cleanup = installMotionPause(browserPlatform);
		stubWindowFocus(false, "visible");
		expect(html).not.toHaveAttribute("data-motion");
		cleanup();
	});
});
