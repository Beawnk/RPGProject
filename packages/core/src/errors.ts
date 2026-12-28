import { z } from "./zod";

/** The only error vocabulary the API speaks. The client translates each code to pt-BR. */
export const ERROR_CODES = [
	"invalid_input",
	"unauthorized",
	"forbidden",
	"not_member",
	"table_not_found",
	"invite_not_found",
	"invite_expired",
	"invite_revoked",
	"table_full",
	"recovery_expired",
	"recovery_used",
	"recovery_revoked",
	"seat_moved",
	"rate_limited",
	"ticket_invalid",
	"no_open_chapter",
	"chapter_not_reopenable",
	"not_author",
	"chapter_closed",
	"reply_unavailable",
	"not_found",
	"internal",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

const HTTP_STATUS: Record<ErrorCode, 400 | 401 | 403 | 404 | 409 | 410 | 429 | 500> = {
	invalid_input: 400,
	unauthorized: 401,
	ticket_invalid: 401,
	/** Phase 2 D-15: story messages only while a chapter is open. */
	no_open_chapter: 409,
	/** Phase 2 D-16: only the last closed chapter comes back, while no other was opened after it. */
	chapter_not_reopenable: 409,
	/** Phase 2 D-09: a message is edited only by whoever wrote it, not even by the GM. */
	not_author: 403,
	/** A story message is edited only while its chapter is open. */
	chapter_closed: 409,
	/**
	 * FEED-11: the message cannot be answered. One answer for every reason (not there, hidden from
	 * this seat, of another session, a line of the system), so it never confirms a hidden message
	 * (T-02.1-06-01).
	 */
	reply_unavailable: 409,
	/** IN-04: an /api path that matches no route (never table_not_found), or a message or chapter not there. */
	not_found: 404,
	forbidden: 403,
	not_member: 404,
	table_not_found: 404,
	invite_not_found: 404,
	invite_expired: 410,
	invite_revoked: 410,
	table_full: 409,
	/** ACCS-05, Phase 2 D-21: a code that gives a seat back, no longer good. */
	recovery_expired: 410,
	recovery_used: 410,
	recovery_revoked: 410,
	/**
	 * Phase 2 D-22: this device had a seat here and a recovery code took it to another device. Never
	 * 401: the client would forget the device, which still has its other tables.
	 */
	seat_moved: 410,
	rate_limited: 429,
	internal: 500,
};

export function httpStatusFor(code: ErrorCode): 400 | 401 | 403 | 404 | 409 | 410 | 429 | 500 {
	return HTTP_STATUS[code];
}

export const errorBodySchema = z.object({ error: z.enum(ERROR_CODES) });
