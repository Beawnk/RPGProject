import { afterEach, describe, expect, it, vi } from "vitest";
import { platform } from "@/platform";
import { addSeen, getOrnaments, getSeenWhispers, markWhispersSeen, setOrnaments } from "./prefs";

const TABLE = "table-a";
const KEY = `rpg.seenWhispers@${platform.serverHost()}`;
const NOTHING = { through: 0, seqs: [] };

afterEach(() => vi.restoreAllMocks());

describe("addSeen", () => {
	it("moves 'through' forward only, and keeps the seqs above it, once each and in order", () => {
		const seen = addSeen({ through: 10, seqs: [] }, { seqs: [15, 12, 15, 8] });
		expect(seen).toEqual({ through: 10, seqs: [12, 15] });
		expect(addSeen(seen, { through: 13 })).toEqual({ through: 13, seqs: [15] });
		expect(addSeen(seen, { through: 5 })).toBe(seen);
	});

	it("answers the same record when nothing is new", () => {
		const seen = { through: 10, seqs: [12] };
		expect(addSeen(seen, { through: 10, seqs: [12, 3] })).toBe(seen);
		expect(addSeen(seen, {})).toBe(seen);
	});
});

describe("seen whispers on this device (UI-SPEC Contador na aba)", () => {
	it("starts with nothing seen", () => {
		expect(getSeenWhispers(TABLE, 1)).toEqual(NOTHING);
	});

	it("keeps what was seen under a key of this server, seq numbers only", () => {
		markWhispersSeen(TABLE, 1, { seqs: [7] });
		markWhispersSeen(TABLE, 1, { through: 4 });
		expect(getSeenWhispers(TABLE, 1)).toEqual({ through: 4, seqs: [7] });
		expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({
			[TABLE]: { "1": { through: 4, seqs: [7] } },
		});
	});

	it("keeps one record per table and session", () => {
		markWhispersSeen(TABLE, 1, { through: 9 });
		markWhispersSeen(TABLE, 2, { through: 20 });
		markWhispersSeen("table-b", 1, { through: 3 });
		expect(getSeenWhispers(TABLE, 1).through).toBe(9);
		expect(getSeenWhispers(TABLE, 2).through).toBe(20);
		expect(getSeenWhispers("table-b", 1).through).toBe(3);
		expect(getSeenWhispers("table-b", 2)).toEqual(NOTHING);
	});

	it.each([
		["not JSON", "{oops"],
		["null", "null"],
		["a list", "[1,2]"],
		["a table that is a number", JSON.stringify({ [TABLE]: 5 })],
		["a record that is a list", JSON.stringify({ [TABLE]: { "1": [3] } })],
		["a text for 'through'", JSON.stringify({ [TABLE]: { "1": { through: "9", seqs: "x" } } })],
	])("reads %s as nothing seen, and writes over it", (_, raw) => {
		localStorage.setItem(KEY, raw);
		expect(getSeenWhispers(TABLE, 1)).toEqual(NOTHING);
		markWhispersSeen(TABLE, 1, { through: 2 });
		expect(getSeenWhispers(TABLE, 1).through).toBe(2);
	});

	it("drops only the damaged values of a record", () => {
		localStorage.setItem(
			KEY,
			JSON.stringify({ [TABLE]: { "1": { through: 4, seqs: [9, "10", null, 6.5, -1, 2] } } }),
		);
		expect(getSeenWhispers(TABLE, 1)).toEqual({ through: 4, seqs: [9] });
	});

	it("never throws when the storage is full or blocked", () => {
		vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
			throw new DOMException("full", "QuotaExceededError");
		});
		expect(() => markWhispersSeen(TABLE, 1, { through: 2 })).not.toThrow();
		vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
			throw new DOMException("blocked", "SecurityError");
		});
		expect(getSeenWhispers(TABLE, 1)).toEqual(NOTHING);
		expect(() => markWhispersSeen(TABLE, 1, { through: 2 })).not.toThrow();
	});
});

describe("the ornaments of this person on this device (Phase 2.2 D-06)", () => {
	const ORNAMENTS_KEY = "rpg.ornaments";

	it("are on while nothing was chosen", () => {
		expect(localStorage.getItem(ORNAMENTS_KEY)).toBeNull();
		expect(getOrnaments()).toBe(true);
	});

	it.each([
		["on", true],
		["OFF", true],
		["{", true],
		["", true],
		["off", false],
	])("reads %j as %s", (stored, on) => {
		localStorage.setItem(ORNAMENTS_KEY, stored);
		expect(getOrnaments()).toBe(on);
	});

	it("keeps what was chosen, both ways", () => {
		setOrnaments(false);
		expect(getOrnaments()).toBe(false);
		setOrnaments(true);
		expect(getOrnaments()).toBe(true);
	});

	it("are on when the storage throws on reading", () => {
		localStorage.setItem(ORNAMENTS_KEY, "off");
		vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
			throw new DOMException("blocked", "SecurityError");
		});
		expect(getOrnaments()).toBe(true);
	});

	it("never throws when the storage throws on writing", () => {
		vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
			throw new DOMException("full", "QuotaExceededError");
		});
		expect(() => setOrnaments(false)).not.toThrow();
	});
});
