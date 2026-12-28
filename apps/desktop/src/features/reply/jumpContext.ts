import { createContext } from "react";

/** The message `seq` looked for in a list, because the answer `from` quotes it. */
export interface JumpSearch {
	status: "searching" | "failed";
	seq: number;
	from: number;
}

/** What a list of messages offers to the quotes drawn in it. */
export interface ListJump {
	/** Goes to the message `seq`, quoted by the answer `from`, in place of any other search. */
	jump: (seq: number, from: number) => void;
	/** How the search of that answer's original is going. */
	statusOf: (from: number) => JumpSearch["status"] | "idle";
	subscribe: (listener: () => void) => () => void;
}

/** The same, for the list itself, which does the searching (useMessageJump). */
export interface ListJumpControls extends ListJump {
	current: () => JumpSearch | null;
	fail: () => void;
	/** Gives up on a search, or ends it well. A failure stays: it waits for the person. */
	stop: () => void;
}

/**
 * The search of one list, one at a time. It lives outside React's state because every quote of the
 * list can start it and shows it: in this way only the quote it is about draws again.
 */
export function createListJump(): ListJumpControls {
	let search: JumpSearch | null = null;
	const listeners = new Set<() => void>();
	function set(next: JumpSearch | null) {
		search = next;
		for (const listener of [...listeners]) listener();
	}
	const searching = () => search?.status === "searching";
	return {
		jump(seq, from) {
			if (searching() && search?.from === from) return;
			set({ status: "searching", seq, from });
		},
		statusOf: (from) => (search?.from === from ? search.status : "idle"),
		subscribe(listener) {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		current: () => search,
		fail() {
			if (search && searching()) set({ ...search, status: "failed" });
		},
		stop() {
			if (searching()) set(null);
		},
	};
}

/**
 * FEED-11: the list a quote is in, so that clicking on it goes to the original there. Its value has
 * to be stable: every quote reads it. Without a list there is nowhere to go, and a quote is only text.
 */
export const JumpContext = createContext<ListJump | null>(null);
