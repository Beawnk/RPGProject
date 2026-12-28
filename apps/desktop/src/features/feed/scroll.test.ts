import { describe, expect, it } from "vitest";
import {
	anchoredScrollTop,
	floatingButton,
	isNearBottom,
	isNearEdge,
	movedByReader,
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

describe("floatingButton (UI-SPEC Botão flutuante da lista)", () => {
	const viewport = 400;
	const near = { distance: viewport, viewport };
	const far = { distance: viewport + 1, viewport };

	it.each([
		// canReturn, hasNew, more than one height away, the end is loaded
		[true, true, true, true, "back"],
		[true, true, true, false, "back"],
		[true, true, false, true, "back"],
		[true, true, false, false, "back"],
		[true, false, true, true, "back"],
		[true, false, true, false, "back"],
		[true, false, false, true, "back"],
		[true, false, false, false, "back"],
		[false, true, true, true, "new"],
		[false, true, true, false, "new"],
		[false, true, false, true, "new"],
		[false, true, false, false, "new"],
		[false, false, true, true, "end"],
		[false, false, true, false, "end"],
		[false, false, false, false, "end"],
		[false, false, false, true, null],
	] as const)(
		"return %s, new %s, far %s, end loaded %s: %s",
		(canReturn, hasNew, isFar, reachesEnd, face) => {
			const place = isFar ? far : near;
			expect(floatingButton({ canReturn, hasNew, reachesEnd, ...place })).toBe(face);
		},
	);

	it("exactly one height from the end there is no button; one pixel more and there is", () => {
		const loaded = { canReturn: false, hasNew: false, reachesEnd: true, viewport };
		expect(floatingButton({ ...loaded, distance: 0 })).toBeNull();
		expect(floatingButton({ ...loaded, distance: 400 })).toBeNull();
		expect(floatingButton({ ...loaded, distance: 401 })).toBe("end");
	});
});

describe("movedByReader", () => {
	it("up to 1px from where the code put the list is the browser rounding it", () => {
		expect(movedByReader(500, 500, 1000)).toBe(false);
		expect(movedByReader(499, 500, 1000)).toBe(false);
		expect(movedByReader(500.5, 500, 1000)).toBe(false);
		expect(movedByReader(498.9, 500, 1000)).toBe(true);
		expect(movedByReader(502, 500, 1000)).toBe(true);
	});

	it("a list that got shorter goes back by itself: nobody scrolled", () => {
		expect(movedByReader(300, 500, 300)).toBe(false);
		expect(movedByReader(250, 500, 300)).toBe(true);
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
