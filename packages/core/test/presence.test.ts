import { describe, expect, it } from "vitest";
import { PRESENCE_STALE_MS, computePresence, type SocketInfo } from "../src/index";

const NOW = 1_000_000;

function socket(overrides: Partial<SocketInfo> = {}): SocketInfo {
	return { seatId: "seat-a", open: true, lastPingAt: null, connectedAt: NOW, ...overrides };
}

describe("computePresence (D-14, ACCS-07)", () => {
	it("counts two sockets of the same seat once", () => {
		const result = computePresence([socket(), socket({ connectedAt: NOW - 10 })], NOW);
		expect(result).toEqual({ online: ["seat-a"], stale: [] });
	});

	it("ignores a socket that is not open", () => {
		const result = computePresence([socket({ seatId: "seat-b", open: false }), socket()], NOW);
		expect(result).toEqual({ online: ["seat-a"], stale: [] });
	});

	it("drops a socket whose last ping is 60,001 ms old and returns its index", () => {
		const result = computePresence(
			[
				socket({ seatId: "seat-b", lastPingAt: NOW - 60_001, connectedAt: NOW - 120_000 }),
				socket(),
			],
			NOW,
		);
		expect(result).toEqual({ online: ["seat-a"], stale: [0] });
	});

	it("keeps a socket whose last ping is exactly the stale limit old", () => {
		const result = computePresence(
			[socket({ lastPingAt: NOW - PRESENCE_STALE_MS, connectedAt: NOW - 120_000 })],
			NOW,
		);
		expect(result).toEqual({ online: ["seat-a"], stale: [] });
	});

	it("uses connectedAt for a socket that never pinged", () => {
		const fresh = computePresence([socket({ connectedAt: NOW - 59_000 })], NOW);
		expect(fresh.online).toEqual(["seat-a"]);
		const old = computePresence([socket({ connectedAt: NOW - 60_001 })], NOW);
		expect(old).toEqual({ online: [], stale: [0] });
	});

	it("a recent ping keeps an old connection online", () => {
		const result = computePresence(
			[socket({ connectedAt: NOW - 3_600_000, lastPingAt: NOW - 20_000 })],
			NOW,
		);
		expect(result.online).toEqual(["seat-a"]);
	});

	it("returns the online seats sorted", () => {
		const result = computePresence(
			[socket({ seatId: "c" }), socket({ seatId: "a" }), socket({ seatId: "b" })],
			NOW,
		);
		expect(result.online).toEqual(["a", "b", "c"]);
	});

	it("accepts a custom stale limit", () => {
		const result = computePresence([socket({ connectedAt: NOW - 11 })], NOW, 10);
		expect(result).toEqual({ online: [], stale: [0] });
	});
});
