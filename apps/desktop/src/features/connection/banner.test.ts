import { describe, expect, it } from "vitest";
import { bannerState, nextBannerChangeAt } from "./banner";

const NOW = 1_000_000;

describe("bannerState (UI-SPEC 'Estados de conexão')", () => {
	it("says 'reconnecting' right after a drop", () => {
		expect(
			bannerState({ status: "reconnecting", lostAt: NOW - 1000, reconnectedAt: null }, NOW),
		).toBe("reconnecting");
		expect(bannerState({ status: "reconnecting", lostAt: null, reconnectedAt: null }, NOW)).toBe(
			"reconnecting",
		);
	});

	it("says 'failed' once the drop is 30 s old", () => {
		expect(
			bannerState({ status: "reconnecting", lostAt: NOW - 30_000, reconnectedAt: null }, NOW),
		).toBe("failed");
		expect(bannerState({ status: "failed", lostAt: null, reconnectedAt: null }, NOW)).toBe(
			"failed",
		);
	});

	it("says 'reconnected' for 3 s after reopening, then nothing", () => {
		expect(bannerState({ status: "open", lostAt: null, reconnectedAt: NOW - 2000 }, NOW)).toBe(
			"reconnected",
		);
		expect(bannerState({ status: "open", lostAt: null, reconnectedAt: NOW - 4000 }, NOW)).toBe(
			"none",
		);
	});

	it("shows nothing on a first open or while connecting", () => {
		expect(bannerState({ status: "open", lostAt: null, reconnectedAt: null }, NOW)).toBe("none");
		expect(bannerState({ status: "connecting", lostAt: null, reconnectedAt: null }, NOW)).toBe(
			"none",
		);
	});
});

describe("nextBannerChangeAt", () => {
	it("is the 30 s mark while reconnecting and the 3 s mark after reopening", () => {
		expect(
			nextBannerChangeAt({ status: "reconnecting", lostAt: NOW, reconnectedAt: null }, NOW),
		).toBe(NOW + 30_000);
		expect(nextBannerChangeAt({ status: "open", lostAt: null, reconnectedAt: NOW }, NOW)).toBe(
			NOW + 3000,
		);
	});

	it("is null when nothing will change by itself", () => {
		expect(
			nextBannerChangeAt(
				{ status: "reconnecting", lostAt: NOW - 30_000, reconnectedAt: null },
				NOW,
			),
		).toBeNull();
		expect(
			nextBannerChangeAt({ status: "open", lostAt: null, reconnectedAt: NOW - 3000 }, NOW),
		).toBeNull();
		expect(
			nextBannerChangeAt({ status: "open", lostAt: null, reconnectedAt: null }, NOW),
		).toBeNull();
	});
});
