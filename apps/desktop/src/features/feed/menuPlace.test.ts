import { describe, expect, it } from "vitest";
import { MENU_GAP, MENU_MARGIN, menuPlace } from "./menuPlace";

const menu = { width: 200, height: 140 };
const phone = { width: 360, height: 740 };
const at = (top: number, height = 80, left = 24, width = 312) => ({ top, left, width, height });
const place = (message: ReturnType<typeof at>, viewport = phone) =>
	menuPlace({ message, menu, viewport });

describe("menuPlace (Phase 2.1 UI-SPEC 'Toque: menu ao segurar')", () => {
	it("in the middle: the message stays and the menu is 8px below it, at its start", () => {
		expect(place(at(300))).toEqual({
			message: at(300),
			menu: { top: 300 + 80 + MENU_GAP, left: 24 },
		});
	});

	it("at the top, under the header: the message comes down to 16px", () => {
		expect(place(at(4))).toEqual({
			message: at(MENU_MARGIN),
			menu: { top: MENU_MARGIN + 80 + MENU_GAP, left: 24 },
		});
	});

	it("at the bottom: no room below, so the menu goes above and the message stays", () => {
		expect(place(at(640))).toEqual({
			message: at(640),
			menu: { top: 640 - MENU_GAP - 140, left: 24 },
		});
	});

	it("partly under the bottom edge: the shortest way that shows both", () => {
		expect(place(at(700))).toEqual({
			message: at(740 - MENU_MARGIN - 80),
			menu: { top: 740 - MENU_MARGIN - 80 - MENU_GAP - 140, left: 24 },
		});
	});

	it("taller than the window: its beginning, cut below, with the whole menu after it", () => {
		const height = 740 - 2 * MENU_MARGIN - MENU_GAP - 140;
		expect(place(at(-200, 1000))).toEqual({
			message: at(MENU_MARGIN, height),
			menu: { top: 740 - MENU_MARGIN - 140, left: 24 },
		});
	});

	it("in a 320x480 window both stay 16px from every edge", () => {
		const viewport = { width: 320, height: 480 };
		expect(place(at(400, 60, 200, 150), viewport)).toEqual({
			message: at(400, 60, 320 - MENU_MARGIN - 150, 150),
			menu: { top: 400 - MENU_GAP - 140, left: 320 - MENU_MARGIN - 200 },
		});
		expect(place(at(100, 60, 4, 400), viewport).message).toMatchObject({
			left: MENU_MARGIN,
			width: 320 - 2 * MENU_MARGIN,
		});
	});
});
