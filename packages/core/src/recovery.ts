import { z } from "./zod";
import { activeInviteSchema, type RecoveryStatus } from "./invite";

/**
 * ACCS-05, Phase 2 D-20 to D-22: a code the GM makes for one player seat. It has the format of an
 * invite (invite.ts), gives back that seat only, works once and lasts RECOVERY_TTL_MS.
 */
export type RecoveryRecord = {
	expiresAt: number;
	revokedAt: number | null;
	usedAt: number | null;
};

/**
 * Revoked wins over used, which wins over expired: whoever types an old code reads what happened
 * to it, not only that time went by. At now = expiresAt it is already expired, like an invite.
 */
export function recoveryStatus(record: RecoveryRecord, now: number): RecoveryStatus {
	if (record.revokedAt !== null) return "revoked";
	if (record.usedAt !== null) return "used";
	if (now >= record.expiresAt) return "expired";
	return "ok";
}

/** What the GM sees in D3: the active code of a seat, or none. */
export const recoveryStateSchema = z.object({ recovery: activeInviteSchema.nullable() });

export type RecoveryState = z.infer<typeof recoveryStateSchema>;
