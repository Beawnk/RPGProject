import { RECONNECT_GRACE_MS } from "@rpg/core";
import { describe, expect, it } from "vitest";
import type { ConnectionState } from "@/store/connectionSlice";
import { appearsOnline, bannerState, nextBannerChangeAt } from "./banner";

const NOW = 1_000_000;

/** A connection state; anything not given is null. */
function conn(
	status: ConnectionState["status"],
	times: Partial<Omit<ConnectionState, "status">> = {},
): ConnectionState {
	return { status, lostAt: null, reconnectedAt: null, droppedAt: null, ...times };
}

/** A drop that started `ago` ms before NOW (no "Tentar agora" yet). */
const dropped = (ago: number) => conn("reconnecting", { lostAt: NOW - ago, droppedAt: NOW - ago });

describe("bannerState (UI-SPEC 'Estados de conexão')", () => {
	it("shows nothing during the first 3 s of a drop", () => {
		expect(bannerState(dropped(1000), NOW)).toBe("none");
		expect(bannerState(dropped(0), NOW)).toBe("none");
	});

	it("says 'reconnecting' once the drop lasts RECONNECT_GRACE_MS", () => {
		expect(bannerState(dropped(RECONNECT_GRACE_MS), NOW)).toBe("reconnecting");
	});

	it("reads a drop the component's clock has not caught up with as just happened", () => {
		expect(bannerState(dropped(-500), NOW)).toBe("none");
	});

	it("keeps today's behavior when the drop has no start time", () => {
		expect(bannerState(conn("reconnecting"), NOW)).toBe("reconnecting");
		expect(bannerState(conn("reconnecting", { lostAt: NOW - 1000 }), NOW)).toBe("reconnecting");
	});

	it("says 'failed' once the drop is 30 s old", () => {
		expect(bannerState(dropped(30_000), NOW)).toBe("failed");
		expect(bannerState(conn("failed"), NOW)).toBe("failed");
	});

	it("never brings the grace back after 'Tentar agora'", () => {
		const retried = conn("reconnecting", { lostAt: NOW, droppedAt: NOW - 40_000 });
		expect(bannerState(retried, NOW)).toBe("reconnecting");
	});

	it("says 'reconnected' for 3 s only after a drop that was shown", () => {
		const longDrop = { droppedAt: NOW - 10_000 };
		expect(bannerState(conn("open", { ...longDrop, reconnectedAt: NOW - 1000 }), NOW)).toBe(
			"reconnected",
		);
		expect(bannerState(conn("open", { ...longDrop, reconnectedAt: NOW - 4000 }), NOW)).toBe("none");
		// A 1 s drop: never shown, so no "Conectado de novo." either.
		expect(
			bannerState(conn("open", { droppedAt: NOW - 2000, reconnectedAt: NOW - 1000 }), NOW),
		).toBe("none");
		// No start time counts as a drop long enough.
		expect(bannerState(conn("open", { reconnectedAt: NOW - 2000 }), NOW)).toBe("reconnected");
	});

	it("shows nothing on a first open or while connecting", () => {
		expect(bannerState(conn("open"), NOW)).toBe("none");
		expect(bannerState(conn("connecting"), NOW)).toBe("none");
	});
});

describe("appearsOnline", () => {
	it("is true when open and during the grace of a drop", () => {
		expect(appearsOnline(conn("open"), NOW)).toBe(true);
		expect(appearsOnline(dropped(1000), NOW)).toBe(true);
	});

	it("is false after the grace, when failed, while connecting and with no drop time", () => {
		expect(appearsOnline(dropped(RECONNECT_GRACE_MS), NOW)).toBe(false);
		expect(appearsOnline(conn("failed", { lostAt: NOW, droppedAt: NOW }), NOW)).toBe(false);
		expect(appearsOnline(conn("connecting"), NOW)).toBe(false);
		expect(appearsOnline(conn("reconnecting"), NOW)).toBe(false);
	});
});

describe("nextBannerChangeAt", () => {
	it("is the grace end, then the 30 s mark, while reconnecting", () => {
		expect(nextBannerChangeAt(dropped(0), NOW)).toBe(NOW + RECONNECT_GRACE_MS);
		const drop = conn("reconnecting", { lostAt: NOW, droppedAt: NOW });
		expect(nextBannerChangeAt(drop, NOW + RECONNECT_GRACE_MS)).toBe(NOW + 30_000);
	});

	it("is the end of 'Conectado de novo.' after a drop that was shown", () => {
		expect(
			nextBannerChangeAt(conn("open", { droppedAt: NOW - 10_000, reconnectedAt: NOW }), NOW),
		).toBe(NOW + 3000);
	});

	it("is null when nothing will change by itself", () => {
		expect(nextBannerChangeAt(dropped(30_000), NOW)).toBeNull();
		expect(
			nextBannerChangeAt(conn("open", { droppedAt: NOW - 10_000, reconnectedAt: NOW - 3000 }), NOW),
		).toBeNull();
		// A short drop: no notice, so no mark.
		expect(
			nextBannerChangeAt(conn("open", { droppedAt: NOW - 1000, reconnectedAt: NOW }), NOW),
		).toBeNull();
		expect(nextBannerChangeAt(conn("open"), NOW)).toBeNull();
	});
});
