import { describe, expect, it } from "vitest";
import { isNearBottom, scrollBehaviorFor } from "./scroll";

describe("scrollBehaviorFor (UI-SPEC Movimento)", () => {
	it("jumps ('auto') when the reader prefers reduced motion", () => {
		expect(scrollBehaviorFor(true)).toBe("auto");
	});

	it("glides ('smooth') when motion is allowed", () => {
		expect(scrollBehaviorFor(false)).toBe("smooth");
	});
});

describe("isNearBottom (UI-SPEC Rolagem)", () => {
	// scrollHeight 1000, clientHeight 400: the end is at scrollTop 600.
	it("counts exactly 80px from the end as near", () => {
		expect(isNearBottom(520, 400, 1000)).toBe(true);
	});

	it("counts 81px from the end as scrolled up", () => {
		expect(isNearBottom(519, 400, 1000)).toBe(false);
	});

	it("counts the end itself as near and honours a custom threshold", () => {
		expect(isNearBottom(600, 400, 1000)).toBe(true);
		expect(isNearBottom(590, 400, 1000, 5)).toBe(false);
	});
});
