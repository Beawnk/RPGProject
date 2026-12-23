import { ERROR_CODES } from "@rpg/core";
import { describe, expect, it } from "vitest";
import { openErrorKind } from "./openErrorKind";

describe("openErrorKind", () => {
	it("a seat that went to another device has a state of its own (Phase 2 D-22)", () => {
		expect(openErrorKind("seat_moved")).toBe("seatMoved");
	});

	it("does not tell a table that is gone from one the device is not in (T-09-02)", () => {
		expect(openErrorKind("not_member")).toBe("notFound");
		expect(openErrorKind("table_not_found")).toBe("notFound");
	});

	it("reads everything else as no connection", () => {
		const explained = ["seat_moved", "not_member", "table_not_found"];
		const others = ERROR_CODES.filter((code) => !explained.includes(code));
		for (const code of [...others, "network" as const]) {
			expect(openErrorKind(code), code).toBe("offline");
		}
	});
});
