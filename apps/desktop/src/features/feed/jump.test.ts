import { describe, expect, it } from "vitest";
import { nextJumpStep } from "./jump";

describe("nextJumpStep (UI-SPEC Pulo até a original)", () => {
	it.each([
		// inWindow, older, hasMoreBefore
		[true, "idle", true, "reach"],
		[true, "idle", false, "reach"],
		[true, "loading", true, "reach"],
		[true, "loading", false, "reach"],
		[true, "failed", true, "reach"],
		[true, "failed", false, "reach"],
		[false, "idle", true, "load"],
		[false, "idle", false, "fail"],
		[false, "loading", true, "wait"],
		[false, "loading", false, "wait"],
		[false, "failed", true, "fail"],
		[false, "failed", false, "fail"],
	] as const)(
		"in the window %s, page before it %s, more before %s: %s",
		(inWindow, older, hasMoreBefore, step) => {
			expect(nextJumpStep({ inWindow, older, hasMoreBefore })).toBe(step);
		},
	);
});
