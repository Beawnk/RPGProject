import { describe, expect, it } from "vitest";
import { PRESENCE_STALE_MS, computePresence, nextSweepAt, type SocketInfo } from "../src/index";

const NOW = 1_000_000;
/** A connection older than any ping in these cases, so the ping is what counts. */
const OLD_CONNECTION = NOW - 2 * PRESENCE_STALE_MS;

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

	it("drops a socket whose last ping is just over the stale limit old and returns its index", () => {
		const result = computePresence(
			[
				socket({
					seatId: "seat-b",
					lastPingAt: NOW - PRESENCE_STALE_MS - 1,
					connectedAt: OLD_CONNECTION,
				}),
				socket(),
			],
			NOW,
		);
		expect(result).toEqual({ online: ["seat-a"], stale: [0] });
	});

	it("keeps a socket whose last ping is exactly the stale limit old", () => {
		const result = computePresence(
			[socket({ lastPingAt: NOW - PRESENCE_STALE_MS, connectedAt: OLD_CONNECTION })],
			NOW,
		);
		expect(result).toEqual({ online: ["seat-a"], stale: [] });
	});

	it("keeps online a hidden browser tab whose throttled ping is 120,000 ms old", () => {
		// Chrome throttles a hidden tab's timers to about one per minute, so the 25 s ping can
		// arrive about 60 s apart (plus slack): the limit is 150 s for this case (PLAT-03).
		const result = computePresence(
			[socket({ lastPingAt: NOW - 120_000, connectedAt: NOW - 600_000 })],
			NOW,
		);
		expect(result).toEqual({ online: ["seat-a"], stale: [] });
	});

	it("uses connectedAt for a socket that never pinged", () => {
		const fresh = computePresence([socket({ connectedAt: NOW - PRESENCE_STALE_MS + 1000 })], NOW);
		expect(fresh.online).toEqual(["seat-a"]);
		const old = computePresence([socket({ connectedAt: NOW - PRESENCE_STALE_MS - 1 })], NOW);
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

describe("PRESENCE_STALE_MS", () => {
	it("is 150 s, so a throttled hidden tab stays online", () => {
		expect(PRESENCE_STALE_MS).toBe(150_000);
	});
});

describe("nextSweepAt (T-10-03)", () => {
	it("returns null when there are no sockets", () => {
		expect(nextSweepAt([], NOW)).toBeNull();
	});

	it("returns null when no socket is open", () => {
		expect(nextSweepAt([socket({ open: false }), socket({ open: false })], NOW)).toBeNull();
	});

	it("returns the moment the oldest fresh socket turns stale", () => {
		const result = nextSweepAt(
			[
				socket({ lastPingAt: NOW - 10_000, connectedAt: OLD_CONNECTION }),
				socket({ seatId: "seat-b", lastPingAt: NOW - 40_000, connectedAt: OLD_CONNECTION }),
				socket({ seatId: "seat-c", connectedAt: NOW - 5_000 }),
			],
			NOW,
		);
		expect(result).toBe(NOW - 40_000 + PRESENCE_STALE_MS + 1);
	});

	it("uses connectedAt for a socket that never pinged", () => {
		expect(nextSweepAt([socket({ connectedAt: NOW - 100_000 })], NOW)).toBe(
			NOW - 100_000 + PRESENCE_STALE_MS + 1,
		);
	});

	it("ignores closed sockets and open sockets already stale", () => {
		const result = nextSweepAt(
			[
				socket({ open: false, connectedAt: NOW - 140_000 }),
				socket({
					seatId: "seat-b",
					lastPingAt: NOW - PRESENCE_STALE_MS - 1,
					connectedAt: OLD_CONNECTION,
				}),
				socket({ seatId: "seat-c", lastPingAt: NOW - 20_000, connectedAt: OLD_CONNECTION }),
			],
			NOW,
		);
		expect(result).toBe(NOW - 20_000 + PRESENCE_STALE_MS + 1);
	});

	it("returns null when every open socket is already stale", () => {
		expect(nextSweepAt([socket({ connectedAt: NOW - PRESENCE_STALE_MS - 1 })], NOW)).toBeNull();
	});

	it("is always after now for a fresh socket", () => {
		expect(
			nextSweepAt(
				[socket({ lastPingAt: NOW - PRESENCE_STALE_MS, connectedAt: OLD_CONNECTION })],
				NOW,
			),
		).toBe(NOW + 1);
	});

	it("honours a custom stale limit", () => {
		expect(nextSweepAt([socket({ connectedAt: NOW - 5 })], NOW, 10)).toBe(NOW - 5 + 10 + 1);
	});
});
