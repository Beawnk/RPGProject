import type { ApiError } from "@/services/api";

export type OpenErrorKind = "offline" | "notFound";

/**
 * UI-SPEC "Estados de conexão" (S5): which centered state a failed open shows.
 * not_member and table_not_found read the same (T-09-02: the screen never confirms that a
 * table id exists); anything else (network, internal, ticket_invalid…) reads as "no connection".
 */
export function openErrorKind(code: ApiError["code"]): OpenErrorKind {
	return code === "not_member" || code === "table_not_found" ? "notFound" : "offline";
}
