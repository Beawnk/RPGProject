import { describe, expect, it } from "vitest";
import { mergeEvents, type TableEvent } from "../src/index";

const event = (seq: number, body = `e${seq}`): TableEvent => ({
	seq,
	type: "narration",
	seatId: "seat-1",
	body,
	createdAt: 1000 + seq,
});

describe("mergeEvents", () => {
	it("sorts by seq whatever the input order", () => {
		const merged = mergeEvents([event(3), event(1)], [event(2)]);
		expect(merged.map((e) => e.seq)).toEqual([1, 2, 3]);
	});

	it("dedupes by seq", () => {
		const merged = mergeEvents([event(1), event(2)], [event(2), event(1), event(3)]);
		expect(merged.map((e) => e.seq)).toEqual([1, 2, 3]);
	});

	it("keeps the incoming copy for an equal seq", () => {
		const merged = mergeEvents([event(1, "old")], [event(1, "new")]);
		expect(merged).toEqual([event(1, "new")]);
	});

	it("does not mutate its inputs", () => {
		const current = [event(2), event(1)];
		mergeEvents(current, [event(3)]);
		expect(current.map((e) => e.seq)).toEqual([2, 1]);
	});
});
