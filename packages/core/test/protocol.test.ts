import { describe, expect, it } from "vitest";
import { serverMessageSchema } from "../src/index";

const event = {
	seq: 3,
	type: "narration",
	seatId: "s1",
	body: "A porta range.",
	createdAt: 1,
	chapterNumber: 1,
};
const chapters = { revision: 2, items: [{ number: 1, title: null, openedAt: 1, closedAt: null }] };
const seat = { id: "s1", role: "gm", kind: "human", displayName: "Bea", joinedAt: 1 };

describe("serverMessageSchema", () => {
	it("accepts events, seats, presence and chapters messages of version 1", () => {
		expect(serverMessageSchema.safeParse({ v: 1, type: "events", events: [event] }).success).toBe(
			true,
		);
		expect(serverMessageSchema.safeParse({ v: 1, type: "seats", seats: [seat] }).success).toBe(
			true,
		);
		expect(serverMessageSchema.safeParse({ v: 1, type: "presence", online: ["s1"] }).success).toBe(
			true,
		);
		expect(serverMessageSchema.safeParse({ v: 1, type: "chapters", chapters }).success).toBe(true);
	});

	it("rejects an unknown type", () => {
		expect(serverMessageSchema.safeParse({ v: 1, type: "hello", events: [] }).success).toBe(false);
	});

	it("rejects a message without v or with another version", () => {
		expect(serverMessageSchema.safeParse({ type: "events", events: [event] }).success).toBe(false);
		expect(serverMessageSchema.safeParse({ v: 2, type: "events", events: [event] }).success).toBe(
			false,
		);
	});

	it("rejects a malformed event inside an events message", () => {
		expect(
			serverMessageSchema.safeParse({ v: 1, type: "events", events: [{ ...event, seq: "3" }] })
				.success,
		).toBe(false);
	});

	it("rejects a chapters message whose list has no revision", () => {
		expect(
			serverMessageSchema.safeParse({ v: 1, type: "chapters", chapters: { items: [] } }).success,
		).toBe(false);
	});
});
