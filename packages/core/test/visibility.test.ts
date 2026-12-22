import { describe, expect, it } from "vitest";
import {
	MAX_PLAYERS,
	audienceSchema,
	isOverheard,
	validateRecipients,
	visibleTo,
	type Audience,
	type SeatStatus,
	type Viewer,
} from "../src/index";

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

describe("isOverheard (FEED-04, D-01: the GM's two tabs)", () => {
	const whisper = (seatId: string, ...to: string[]) => ({
		seatId,
		audience: { kind: "whisper" as const, to },
	});

	it("is false for a whisper the GM wrote", () => {
		expect(isOverheard(whisper("gm", "bia"), gm)).toBe(false);
	});

	it("is false for a whisper that names the GM, alone or with others", () => {
		expect(isOverheard(whisper("ana", "gm"), gm)).toBe(false);
		expect(isOverheard(whisper("ana", "bia", "gm"), gm)).toBe(false);
	});

	it("is true for a whisper between players", () => {
		expect(isOverheard(whisper("ana", "bia"), gm)).toBe(true);
		expect(isOverheard(whisper("ana", "bia", "caio"), gm)).toBe(true);
	});

	it("is false for what was said to the whole table", () => {
		expect(isOverheard({ seatId: "ana", audience: table }, gm)).toBe(false);
	});

	it("is false for any player, even one who is not in the whisper", () => {
		expect([ana, bia, caio].map((viewer) => isOverheard(whisper("ana", "bia"), viewer))).toEqual([
			false,
			false,
			false,
		]);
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

describe("validateRecipients (Phase 2 D-01, D-02, T-02-04-03)", () => {
	const seat = (id: string, status: SeatStatus = "active") => ({ id, status });
	const players = Array.from({ length: MAX_PLAYERS }, (_, i) => `p${i + 1}`);
	/** A full table (GM plus MAX_PLAYERS players) and one seat that left. */
	const seats = [seat("gm"), ...players.map((id) => seat(id)), seat("old", "inactive")];
	const refused = { ok: false, error: "invalid_input" };

	it("reads an empty list as the whole table", () => {
		expect(validateRecipients(seats, "gm", [])).toEqual({ ok: true, value: { kind: "table" } });
	});

	it("accepts one recipient, and every other seat of a full table", () => {
		expect(validateRecipients(seats, "gm", ["p1"])).toEqual({
			ok: true,
			value: { kind: "whisper", to: ["p1"] },
		});
		expect(validateRecipients(seats, "gm", players).ok).toBe(true);
		expect(validateRecipients(seats, "p1", ["gm", ...players.slice(1)]).ok).toBe(true);
	});

	it("stores the list sorted, without touching the one it received", () => {
		const to = ["p3", "p1", "p2"];
		expect(validateRecipients(seats, "gm", to)).toEqual({
			ok: true,
			value: { kind: "whisper", to: ["p1", "p2", "p3"] },
		});
		expect(to).toEqual(["p3", "p1", "p2"]);
	});

	it("never adds the GM to a whisper between players (D-25)", () => {
		expect(validateRecipients(seats, "p1", ["p2"])).toEqual({
			ok: true,
			value: { kind: "whisper", to: ["p2"] },
		});
	});

	it("refuses more than MAX_PLAYERS ids", () => {
		const crowded = [...seats, seat("p7")];
		expect(validateRecipients(crowded, "gm", [...players, "p7"])).toEqual(refused);
	});

	it.each([
		["a repeated id", ["p1", "p1"]],
		["the author", ["gm"]],
		["the author among others", ["p1", "gm"]],
		["an id of another table", ["p1", "stranger"]],
		["an inactive seat", ["old"]],
	])("refuses %s", (_name, to) => {
		expect(validateRecipients(seats, "gm", to)).toEqual(refused);
	});
});
