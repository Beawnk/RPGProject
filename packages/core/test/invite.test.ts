import { describe, expect, it } from "vitest";
import {
	INVITE_ALPHABET,
	INVITE_CODE_LENGTH,
	INVITE_TTL_MS,
	extractInviteCode,
	formatInviteCode,
	generateInviteCode,
	inviteCodeSchema,
	invitePreviewSchema,
	inviteStatus,
	isValidInviteCode,
	normalizeInviteCode,
	type InviteRecord,
} from "../src/index";

/** A fill function that hands out the given bytes in order (then repeats the last chunk). */
function fixedBytes(values: number[]) {
	let position = 0;
	return (bytes: Uint8Array<ArrayBuffer>) => {
		for (let i = 0; i < bytes.length; i++) {
			bytes[i] = values[position % values.length]!;
			position += 1;
		}
		return bytes;
	};
}

describe("INVITE_ALPHABET (D-17)", () => {
	it("has 31 symbols and none of 0, O, 1, I, L", () => {
		expect(INVITE_ALPHABET).toBe("23456789ABCDEFGHJKMNPQRSTUVWXYZ");
		expect(INVITE_ALPHABET).toHaveLength(31);
		for (const ambiguous of ["0", "O", "1", "I", "L"]) {
			expect(INVITE_ALPHABET).not.toContain(ambiguous);
		}
		expect(new Set(INVITE_ALPHABET).size).toBe(31);
		expect(INVITE_CODE_LENGTH).toBe(6);
	});
});

describe("normalizeInviteCode / extractInviteCode", () => {
	it("uppercases and drops spaces and hyphens", () => {
		expect(normalizeInviteCode("k7m 3qx")).toBe("K7M3QX");
		expect(normalizeInviteCode(" K7M-3QX ")).toBe("K7M3QX");
	});

	it("extracts the code from typed text and from a pasted link", () => {
		expect(extractInviteCode("k7m 3qx")).toBe("K7M3QX");
		expect(extractInviteCode("K7M-3QX")).toBe("K7M3QX");
		expect(extractInviteCode("https://rpgmesa.bsineleck.workers.dev/#/entrar/K7M3QX")).toBe(
			"K7M3QX",
		);
		expect(extractInviteCode("https://x.dev/#/entrar/k7m-3qx/?a=1")).toBe("K7M3QX");
		expect(extractInviteCode("https://x.dev/#/entrar/K7M3QX?utm=1")).toBe("K7M3QX");
	});

	it("takes only the code from a link pasted with the text around it (WR-57)", () => {
		const message =
			'Entra na minha mesa de RPG "A Sala Escura"! Abre este link: https://x.dev/#/entrar/K7M3QX — ou, no app, usa o código K7M-3QX. Vale até 22 de dezembro.';
		expect(extractInviteCode(message)).toBe("K7M3QX");
		expect(extractInviteCode("(https://x.dev/#/entrar/K7M3QX)")).toBe("K7M3QX");
		expect(extractInviteCode("https://x.dev/#/entrar/K7M3QX.")).toBe("K7M3QX");
		expect(extractInviteCode("<https://x.dev/#/entrar/K7M3QX>")).toBe("K7M3QX");
		expect(extractInviteCode("https://x.dev/#/entrar/K7M-3QX e mais texto")).toBe("K7M3QX");
	});

	it("keeps a short or invalid link segment as is, so the format error can show", () => {
		expect(extractInviteCode("https://x.dev/#/entrar/K7M e mais")).toBe("K7M");
		expect(extractInviteCode("https://x.dev/#/entrar/K0M3QX")).toBe("K0M3QX");
	});

	it("keeps characters outside the alphabet so the field can show what was typed", () => {
		expect(extractInviteCode("k0m-3qx")).toBe("K0M3QX");
	});
});

describe("isValidInviteCode", () => {
	it("accepts 6 alphabet symbols only", () => {
		expect(isValidInviteCode("K7M3QX")).toBe(true);
		expect(isValidInviteCode("K7M3Q")).toBe(false);
		expect(isValidInviteCode("K7M3QXZ")).toBe(false);
		for (const bad of ["K7M3Q0", "K7M3QO", "K7M3Q1", "K7M3QI", "K7M3QL", "K7M3Q!", "k7m3qx"]) {
			expect(isValidInviteCode(bad)).toBe(false);
		}
	});

	it("inviteCodeSchema normalizes before checking", () => {
		expect(inviteCodeSchema.parse("k7m-3qx")).toBe("K7M3QX");
		expect(inviteCodeSchema.safeParse("K7M-3QO").success).toBe(false);
	});
});

describe("formatInviteCode", () => {
	it("puts a hyphen after the 3rd character when longer than 3", () => {
		expect(formatInviteCode("K7M3QX")).toBe("K7M-3QX");
		expect(formatInviteCode("K7M3")).toBe("K7M-3");
		expect(formatInviteCode("K7M")).toBe("K7M");
		expect(formatInviteCode("")).toBe("");
	});
});

describe("generateInviteCode", () => {
	it("maps every kept byte to an alphabet symbol and reaches all 31 symbols", () => {
		const seen = new Set<string>();
		for (let byte = 0; byte < 248; byte++) {
			const code = generateInviteCode(fixedBytes([byte]));
			expect(code).toBe(INVITE_ALPHABET[byte % 31]!.repeat(6));
			seen.add(code[0]!);
		}
		expect(seen.size).toBe(31);
	});

	it("maps byte % 31 and discards bytes ≥ 248 (rejection sampling)", () => {
		// 248..255 are skipped; 0 → "2", 30 → "Z", 31 → "2", 247 → 247 % 31 = 30 → "Z", 1 → "3", 32 → "3"
		const code = generateInviteCode(fixedBytes([248, 0, 255, 30, 31, 250, 247, 1, 32]));
		expect(code).toBe("2Z2Z33");
	});

	it("draws more bytes when a whole chunk is rejected", () => {
		const chunks = [new Array(16).fill(255), new Array(16).fill(3)].flat();
		expect(generateInviteCode(fixedBytes(chunks))).toBe("555555");
	});
});

describe("inviteStatus (D-18, D-19, D-22)", () => {
	const createdAt = 1_000_000;
	const base: InviteRecord = {
		code: "K7M3QX",
		createdAt,
		expiresAt: createdAt + INVITE_TTL_MS,
		revokedAt: null,
	};

	it("is ok before expiry with free seats", () => {
		expect(inviteStatus(base, createdAt, 0)).toBe("ok");
		expect(inviteStatus(base, base.expiresAt - 1, 5)).toBe("ok");
	});

	it("is expired exactly at expiresAt", () => {
		expect(inviteStatus(base, base.expiresAt, 0)).toBe("expired");
	});

	it("is full with 6 players", () => {
		expect(inviteStatus(base, createdAt, 6)).toBe("full");
	});

	it("revoked wins over expired, expired wins over full", () => {
		const revoked = { ...base, revokedAt: createdAt + 1 };
		expect(inviteStatus(revoked, base.expiresAt + 1, 6)).toBe("revoked");
		expect(inviteStatus(base, base.expiresAt, 6)).toBe("expired");
	});
});

describe("invitePreviewSchema (ACCS-02)", () => {
	it("has exactly the kind, tableName, gmName, status and expiresAt", () => {
		expect(Object.keys(invitePreviewSchema.shape).sort()).toEqual([
			"expiresAt",
			"gmName",
			"kind",
			"status",
			"tableName",
		]);
	});
});
