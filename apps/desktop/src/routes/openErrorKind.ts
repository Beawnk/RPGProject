import type { ApiError } from "@/services/api";

export type OpenErrorKind = "offline" | "notFound" | "seatMoved";

/**
 * UI-SPEC "Estados de conexão" (S5): which centered state a failed open shows.
 * not_member and table_not_found read the same (T-09-02: the screen never confirms that a
 * table id exists); seat_moved is only said to the device that had the seat (Phase 2 D-22);
 * anything else (network, internal, ticket_invalid…) reads as "no connection".
 */
export function openErrorKind(code: ApiError["code"]): OpenErrorKind {
	if (code === "seat_moved") return "seatMoved";
	return code === "not_member" || code === "table_not_found" ? "notFound" : "offline";
}
