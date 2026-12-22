import { describe, expect, it } from "vitest";
import {
	anchoredScrollTop,
	isNearBottom,
	isNearEdge,
	PAGE_EDGE_PX,
	scrollBehaviorFor,
} from "./scroll";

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

describe("isNearEdge (UI-SPEC Paginação)", () => {
	it("asks for a page from 200px of the edge on", () => {
		expect(PAGE_EDGE_PX).toBe(200);
		expect(isNearEdge(200)).toBe(true);
		expect(isNearEdge(201)).toBe(false);
	});

	it("a list with nothing left to scroll is at both edges", () => {
		expect(isNearEdge(0)).toBe(true);
		expect(isNearEdge(-300)).toBe(true);
	});
});

describe("anchoredScrollTop (UI-SPEC Paginação)", () => {
	it("moves by exactly what entered above the message", () => {
		// A message at 500 seen 30px below the top (scrollTop 470); 2,000px enter above it.
		expect(anchoredScrollTop(500, 30)).toBe(470);
		expect(anchoredScrollTop(2500, 30)).toBe(2470);
	});

	it("keeps a long message whose top is already out of sight", () => {
		expect(anchoredScrollTop(2500, -120)).toBe(2620);
	});
});
