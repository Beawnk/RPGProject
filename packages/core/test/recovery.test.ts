import { describe, expect, it } from "vitest";
import {
	RECOVERY_TTL_MS,
	codePreviewSchema,
	httpStatusFor,
	recoveryStateSchema,
	recoveryStatus,
	type RecoveryRecord,
} from "../src/index";

const createdAt = 1_000_000;
const record: RecoveryRecord = {
	expiresAt: createdAt + RECOVERY_TTL_MS,
	revokedAt: null,
	usedAt: null,
};

describe("recoveryStatus (ACCS-05, Phase 2 D-21)", () => {
	it("lasts 24 hours: ok until the last millisecond, expired exactly at expiresAt", () => {
		expect(RECOVERY_TTL_MS).toBe(86_400_000);
		expect(recoveryStatus(record, createdAt)).toBe("ok");
		expect(recoveryStatus(record, record.expiresAt - 1)).toBe("ok");
		expect(recoveryStatus(record, record.expiresAt)).toBe("expired");
		expect(recoveryStatus(record, record.expiresAt + 1)).toBe("expired");
	});

	it("works once", () => {
		expect(recoveryStatus({ ...record, usedAt: createdAt + 1 }, createdAt + 2)).toBe("used");
	});

	it("revoked wins over used, and used wins over expired", () => {
		const used = { ...record, usedAt: createdAt + 1 };
		const late = record.expiresAt + 1;
		expect(recoveryStatus(used, late)).toBe("used");
		expect(recoveryStatus({ ...used, revokedAt: createdAt + 2 }, late)).toBe("revoked");
		expect(recoveryStatus({ ...record, revokedAt: createdAt + 2 }, late)).toBe("revoked");
	});
});

describe("codePreviewSchema (Phase 2 D-21)", () => {
	const invite = {
		kind: "invite",
		tableName: "A Sala Escura",
		gmName: "Bea",
		status: "ok",
		expiresAt: 1,
	};
	const recovery = {
		kind: "recovery",
		tableName: "A Sala Escura",
		seatName: "Ana",
		status: "ok",
		expiresAt: 1,
		replacesSeatName: null,
	};

	it("tells the two kinds of code apart, each with its own statuses", () => {
		expect(codePreviewSchema.parse(invite)).toEqual(invite);
		expect(codePreviewSchema.parse(recovery)).toEqual(recovery);
		expect(codePreviewSchema.safeParse({ ...invite, status: "used" }).success).toBe(false);
		expect(codePreviewSchema.safeParse({ ...recovery, status: "full" }).success).toBe(false);
		expect(codePreviewSchema.safeParse({ ...invite, kind: undefined }).success).toBe(false);
	});

	it("keeps nothing but these keys, so a device id could never pass through it", () => {
		const parsed = codePreviewSchema.parse({ ...recovery, movedFromDeviceId: "old" });
		expect(parsed).toEqual(recovery);
	});
});

describe("recoveryStateSchema and the error codes", () => {
	it("holds the active code of a seat, or none", () => {
		const active = { code: "K7M3QX", createdAt: 1, expiresAt: 2 };
		expect(recoveryStateSchema.safeParse({ recovery: active }).success).toBe(true);
		expect(recoveryStateSchema.safeParse({ recovery: null }).success).toBe(true);
		expect(recoveryStateSchema.safeParse({}).success).toBe(false);
	});

	it("answers 410 for a code that is over and for a seat that moved (never 401)", () => {
		for (const code of [
			"recovery_expired",
			"recovery_used",
			"recovery_revoked",
			"seat_moved",
		] as const) {
			expect(httpStatusFor(code)).toBe(410);
		}
	});
});
