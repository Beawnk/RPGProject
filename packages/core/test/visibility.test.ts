import { describe, expect, it } from "vitest";
import { MAX_PLAYERS, audienceSchema, visibleTo, type Audience, type Viewer } from "../src/index";

const gm: Viewer = { id: "gm", role: "gm" };
const ana: Viewer = { id: "ana", role: "player" };
const bia: Viewer = { id: "bia", role: "player" };
const caio: Viewer = { id: "caio", role: "player" };

const table: Audience = { kind: "table" };
const toBia: Audience = { kind: "whisper", to: ["bia"] };

describe("visibleTo (Phase 2 D-01, D-25, ACCS-06)", () => {
	it("shows a table event to every seat", () => {
		const record = { seatId: "ana", audience: table };
		expect([gm, ana, bia, caio].map((viewer) => visibleTo(record, viewer))).toEqual([
			true,
			true,
			true,
			true,
		]);
	});

	it("shows a whisper to its author", () => {
		expect(visibleTo({ seatId: "ana", audience: toBia }, ana)).toBe(true);
	});

	it("shows a whisper to a listed recipient", () => {
		expect(visibleTo({ seatId: "ana", audience: toBia }, bia)).toBe(true);
	});

	it("shows every whisper to the GM, listed or not", () => {
		expect(visibleTo({ seatId: "ana", audience: toBia }, gm)).toBe(true);
	});

	it("hides a whisper from a third player", () => {
		expect(visibleTo({ seatId: "ana", audience: toBia }, caio)).toBe(false);
		expect(visibleTo({ seatId: "gm", audience: toBia }, caio)).toBe(false);
	});
});

describe("audienceSchema", () => {
	it("accepts the whole table and a whisper with 1 to MAX_PLAYERS recipients", () => {
		expect(audienceSchema.safeParse(table).success).toBe(true);
		expect(audienceSchema.safeParse(toBia).success).toBe(true);
		const seats = (count: number) => Array.from({ length: count }, (_, i) => `s${i}`);
		expect(audienceSchema.safeParse({ kind: "whisper", to: seats(MAX_PLAYERS) }).success).toBe(
			true,
		);
		expect(audienceSchema.safeParse({ kind: "whisper", to: seats(MAX_PLAYERS + 1) }).success).toBe(
			false,
		);
	});

	it("refuses a whisper to nobody and an unknown kind", () => {
		expect(audienceSchema.safeParse({ kind: "whisper", to: [] }).success).toBe(false);
		expect(audienceSchema.safeParse({ kind: "whisper" }).success).toBe(false);
		expect(audienceSchema.safeParse({ kind: "gm" }).success).toBe(false);
	});
});
