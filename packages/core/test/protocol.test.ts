import { describe, expect, it } from "vitest";
import { PROTOCOL_VERSION, serverMessageSchema } from "../src/index";

const event = {
	seq: 3,
	type: "message",
	seatId: "s1",
	blocks: [{ type: "narration", text: "A porta range." }],
	createdAt: 1,
	chapterNumber: 1,
	audience: { kind: "table" },
	targetSeq: null,
	reply: null,
};
const chapters = { revision: 2, items: [{ number: 1, title: null, openedAt: 1, closedAt: null }] };
const seat = {
	id: "s1",
	role: "gm",
	kind: "human",
	displayName: "Bea",
	joinedAt: 1,
	status: "active",
};
const seats = { revision: 1, items: [seat] };

/** One frame of each type, without its version. */
const frames = [
	{ type: "events", events: [event] },
	{ type: "seats", seats },
	{ type: "presence", online: ["s1"] },
	{ type: "chapters", chapters },
];

describe("serverMessageSchema", () => {
	it.each(frames)("accepts $type in version 3 only, the current one", (frame) => {
		expect(PROTOCOL_VERSION).toBe(3);
		expect(serverMessageSchema.safeParse({ v: 3, ...frame }).success).toBe(true);
		for (const v of [1, 2, 4, "3", null]) {
			expect(serverMessageSchema.safeParse({ v, ...frame }).success, `v: ${v}`).toBe(false);
		}
		expect(serverMessageSchema.safeParse(frame).success, "no v").toBe(false);
	});

	it("rejects an unknown type", () => {
		expect(
			serverMessageSchema.safeParse({ v: PROTOCOL_VERSION, type: "hello", events: [] }).success,
		).toBe(false);
	});

	it("rejects a malformed event inside an events message", () => {
		expect(
			serverMessageSchema.safeParse({
				v: PROTOCOL_VERSION,
				type: "events",
				events: [{ ...event, seq: "3" }],
			}).success,
		).toBe(false);
	});

	it("rejects a chapters message whose list has no revision", () => {
		expect(
			serverMessageSchema.safeParse({
				v: PROTOCOL_VERSION,
				type: "chapters",
				chapters: { items: [] },
			}).success,
		).toBe(false);
	});

	it("rejects a seats message that is a bare array (no revision to order it by)", () => {
		expect(
			serverMessageSchema.safeParse({ v: PROTOCOL_VERSION, type: "seats", seats: [seat] }).success,
		).toBe(false);
	});
});
