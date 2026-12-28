import type { PageStatus } from "@/store/tableSlice";

/** What a search for a message does next. */
export type JumpStep = "reach" | "load" | "wait" | "fail";

/**
 * Phase 2.1 UI-SPEC "Pulo até a original": an answer is always newer than what it quotes, so a
 * message that is not in the window is before it, and the search only ever goes to older pages, one
 * at a time (`older`: where that side of the window stands). It ends at the beginning of the list
 * (T-02.1-09-02), in the same way as when a page fails: nobody learns why (T-02.1-09-01).
 */
export function nextJumpStep({
	inWindow,
	older,
	hasMoreBefore,
}: {
	inWindow: boolean;
	older: PageStatus;
	hasMoreBefore: boolean;
}): JumpStep {
	if (inWindow) return "reach";
	if (older === "loading") return "wait";
	return older === "idle" && hasMoreBefore ? "load" : "fail";
}
