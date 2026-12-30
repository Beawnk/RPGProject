import { describe, expect, it } from "vitest";
import { makeChapter, makeCurrentEvent, makeSeat } from "@/test/fixtures";
import { messageOptions } from "./messageOptions";

const seats = [
	makeSeat(),
	makeSeat({ id: "ana", role: "player", displayName: "Ana" }),
	makeSeat({ id: "bia", role: "player", displayName: "Bia" }),
];
const open = [makeChapter()];
const closed = [makeChapter({ closedAt: 5 })];

function options(
	overrides: Parameters<typeof makeCurrentEvent>[0] = {},
	rest: Partial<Parameters<typeof messageOptions>[0]> = {},
) {
	return messageOptions({
		event: makeCurrentEvent({ type: "action", seatId: "ana", ...overrides }),
		seats,
		mySeatId: "ana",
		chapters: open,
		viewedChapter: 1,
		...rest,
	});
}

describe("messageOptions (Phase 2.1 UI-SPEC 'Opções da mensagem')", () => {
	it("answer, copy and edit my message, in this order", () => {
		expect(options()).toEqual(["reply", "copy", "edit"]);
	});

	it("answer and copy somebody else's, the GM's too", () => {
		expect(options({ seatId: "bia" })).toEqual(["reply", "copy"]);
		expect(options({ seatId: "bia" }, { mySeatId: "gm" })).toEqual(["reply", "copy"]);
	});

	it("nothing in a closed session, mine or not", () => {
		expect(options({}, { chapters: closed })).toEqual([]);
		expect(options({ seatId: "bia" }, { chapters: closed })).toEqual([]);
	});

	it("reading an old session while another is open: nobody else's message is answered", () => {
		const chapters = [makeChapter({ closedAt: 5 }), makeChapter({ number: 2 })];
		expect(options({ seatId: "bia" }, { chapters, viewedChapter: 1 })).toEqual([]);
	});

	it("the Conversa has no session: answered and edited with every one closed", () => {
		expect(options({ type: "ooc" }, { chapters: closed })).toEqual(["reply", "copy", "edit"]);
		expect(options({ type: "ooc", seatId: "bia" }, { chapters: closed })).toEqual([
			"reply",
			"copy",
		]);
	});

	it("a whisper with nobody of it left has no answer: mine is still copied and edited", () => {
		const gone = seats.map((seat) =>
			seat.id === "bia" ? { ...seat, status: "inactive" as const } : seat,
		);
		const whisper = { audience: { kind: "whisper" as const, to: ["ana"] }, seatId: "bia" };
		expect(options(whisper, { seats: gone })).toEqual([]);
		const mine = { audience: { kind: "whisper" as const, to: ["bia"] } };
		expect(options(mine, { seats: gone })).toEqual(["copy", "edit"]);
	});

	it("before the seat is known there is nothing", () => {
		expect(options({}, { mySeatId: null })).toEqual([]);
	});
});
