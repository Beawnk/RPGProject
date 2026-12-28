import { describe, expect, it } from "vitest";
import { serverMessageSchema } from "../src/index";

const event = {
	seq: 3,
	type: "message",
	seatId: "s1",
	blocks: [{ type: "narration", text: "A porta range." }],
	createdAt: 1,
	chapterNumber: 1,
	audience: { kind: "table" },
	targetSeq: null,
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

describe("serverMessageSchema", () => {
	it("accepts events, seats, presence and chapters messages of version 2", () => {
		expect(serverMessageSchema.safeParse({ v: 2, type: "events", events: [event] }).success).toBe(
			true,
		);
		expect(serverMessageSchema.safeParse({ v: 2, type: "seats", seats }).success).toBe(true);
		expect(serverMessageSchema.safeParse({ v: 2, type: "presence", online: ["s1"] }).success).toBe(
			true,
		);
		expect(serverMessageSchema.safeParse({ v: 2, type: "chapters", chapters }).success).toBe(true);
	});

	it("rejects an unknown type", () => {
		expect(serverMessageSchema.safeParse({ v: 2, type: "hello", events: [] }).success).toBe(false);
	});

	it("rejects a message without v or with another version", () => {
		expect(serverMessageSchema.safeParse({ type: "events", events: [event] }).success).toBe(false);
		expect(serverMessageSchema.safeParse({ v: 1, type: "events", events: [event] }).success).toBe(
			false,
		);
	});

	it("rejects a malformed event inside an events message", () => {
		expect(
			serverMessageSchema.safeParse({ v: 2, type: "events", events: [{ ...event, seq: "3" }] })
				.success,
		).toBe(false);
	});

	it("rejects a chapters message whose list has no revision", () => {
		expect(
			serverMessageSchema.safeParse({ v: 2, type: "chapters", chapters: { items: [] } }).success,
		).toBe(false);
	});

	it("rejects a seats message that is a bare array (no revision to order it by)", () => {
		expect(serverMessageSchema.safeParse({ v: 2, type: "seats", seats: [seat] }).success).toBe(
			false,
		);
	});
});
