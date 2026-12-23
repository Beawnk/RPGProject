import { z } from "./zod";
import type { FillRandom } from "./ids";
import { MAX_PLAYERS } from "./limits";

/** D-17: 31 symbols, no 0, O, 1, I or L (they are easy to confuse when read aloud or typed). */
export const INVITE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const INVITE_CODE_LENGTH = 6;

/** Highest byte value kept by the generator: 248 = 8 × 31, so `byte % 31` is uniform below it. */
const REJECT_FROM = 256 - (256 % INVITE_ALPHABET.length);
const LINK_MARKER = "#/entrar/";
const VALID_CODE = new RegExp(`^[${INVITE_ALPHABET}]{${INVITE_CODE_LENGTH}}$`);
const CODE_PREFIX = new RegExp(`^[${INVITE_ALPHABET}]{${INVITE_CODE_LENGTH}}`);
/** What a code segment in a link can hold (letters, digits, hyphen); anything else ends it. */
const LINK_SEGMENT = /^[A-Za-z0-9-]*/;

/** Uppercases and drops whitespace and hyphens: "k7m 3qx" and "K7M-3QX" both become "K7M3QX". */
export function normalizeInviteCode(input: string): string {
	return input.toUpperCase().replace(/[\s-]+/g, "");
}

/**
 * Turns whatever the person typed or pasted into a code: a full invite link
 * (".../#/entrar/K7M3QX") gives the segment after "#/entrar/", anything else is normalized as is.
 * WR-57: the segment ends at the first character a code cannot have, so a link pasted with
 * the text around it (the app's own invite message, or a chat's trailing ")", "." or ">")
 * still gives the code; when that segment starts with a valid code, only the code is kept.
 * Client and server use this same function (Pitfall 6).
 */
export function extractInviteCode(input: string): string {
	const at = input.indexOf(LINK_MARKER);
	if (at === -1) return normalizeInviteCode(input);
	const rest = input.slice(at + LINK_MARKER.length);
	const segment = normalizeInviteCode(LINK_SEGMENT.exec(rest)?.[0] ?? "");
	return CODE_PREFIX.exec(segment)?.[0] ?? segment;
}

/** True for exactly 6 symbols of the alphabet (expects a normalized code). */
export function isValidInviteCode(code: string): boolean {
	return VALID_CODE.test(code);
}

/** Display form: hyphen after the 3rd character ("K7M3QX" → "K7M-3QX", "K7M3" → "K7M-3"). */
export function formatInviteCode(code: string): string {
	return code.length > 3 ? `${code.slice(0, 3)}-${code.slice(3)}` : code;
}

/**
 * New random code. Rejection sampling: bytes ≥ 248 are discarded, so each of the 31 symbols is
 * equally likely (256 is not a multiple of 31). Randomness is injected (crypto.getRandomValues).
 */
export function generateInviteCode(fill: FillRandom): string {
	let code = "";
	while (code.length < INVITE_CODE_LENGTH) {
		const bytes = fill(new Uint8Array(16));
		for (const byte of bytes) {
			if (byte >= REJECT_FROM) continue;
			code += INVITE_ALPHABET[byte % INVITE_ALPHABET.length]!;
			if (code.length === INVITE_CODE_LENGTH) break;
		}
	}
	return code;
}

export type InviteRecord = {
	code: string;
	createdAt: number;
	expiresAt: number;
	revokedAt: number | null;
};

export const inviteStatusSchema = z.enum(["ok", "expired", "revoked", "full"]);
export type InviteStatus = z.infer<typeof inviteStatusSchema>;

/**
 * D-18, D-19, D-22: revoked wins over expired (at now = expiresAt the code is already expired),
 * which wins over a full table (MAX_PLAYERS player seats).
 */
export function inviteStatus(invite: InviteRecord, now: number, playerCount: number): InviteStatus {
	if (invite.revokedAt !== null) return "revoked";
	if (now >= invite.expiresAt) return "expired";
	if (playerCount >= MAX_PLAYERS) return "full";
	return "ok";
}

/** A code as it arrives from a URL or a form: normalized, then checked against the alphabet. */
export const inviteCodeSchema = z.string().transform(normalizeInviteCode).refine(isValidInviteCode);

/** ACCS-02: the only things someone with just a code may learn about a table. */
export const invitePreviewSchema = z.object({
	kind: z.literal("invite"),
	tableName: z.string(),
	gmName: z.string(),
	status: inviteStatusSchema,
	expiresAt: z.number().int(),
});

/** How a recovery code stands (recoveryStatus, recovery.ts). */
export const recoveryStatusSchema = z.enum(["ok", "expired", "used", "revoked"]);

/**
 * ACCS-05: the same for a code that gives a seat back. `replacesSeatName` is the seat this very
 * device took later at the same table and loses with the recovery (Phase 2 D-23), else null.
 */
export const recoveryPreviewSchema = z.object({
	kind: z.literal("recovery"),
	tableName: z.string(),
	seatName: z.string(),
	status: recoveryStatusSchema,
	expiresAt: z.number().int(),
	replacesSeatName: z.string().nullable(),
});

/** Phase 2 D-21: both kinds of code are typed in the same field, so one preview answers both. */
export const codePreviewSchema = z.discriminatedUnion("kind", [
	invitePreviewSchema,
	recoveryPreviewSchema,
]);

export const activeInviteSchema = z.object({
	code: z.string(),
	createdAt: z.number().int(),
	expiresAt: z.number().int(),
});

/** What the GM sees in D1: the active invite (or none), when the last one expired, seats taken. */
export const inviteStateSchema = z.object({
	invite: activeInviteSchema.nullable(),
	lastExpiredAt: z.number().int().nullable(),
	playerCount: z.number().int(),
});

export const joinResultSchema = z.object({ tableId: z.string(), alreadyMember: z.boolean() });

/** D-18: revoking with no active invite is not an error; `revoked` tells whether one was active. */
export const revokeResultSchema = z.object({ revoked: z.boolean() });

export type InvitePreview = z.infer<typeof invitePreviewSchema>;
export type RecoveryStatus = z.infer<typeof recoveryStatusSchema>;
export type RecoveryPreview = z.infer<typeof recoveryPreviewSchema>;
export type CodePreview = z.infer<typeof codePreviewSchema>;
export type ActiveInvite = z.infer<typeof activeInviteSchema>;
export type InviteState = z.infer<typeof inviteStateSchema>;
export type JoinResult = z.infer<typeof joinResultSchema>;
export type RevokeResult = z.infer<typeof revokeResultSchema>;
