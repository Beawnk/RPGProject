import { createContext } from "react";

/** What a list of messages offers to the quotes drawn in it (useMessageJump). */
export interface ListJump {
	/** Goes to the message `seq`, quoted by the answer `from`. */
	jump: (seq: number, from: number) => void;
}

/**
 * FEED-11: the list a quote is in, so that clicking on it goes to the original there. Its value has
 * to be stable: every quote reads it. Without a list there is nowhere to go, and a quote is only text.
 */
export const JumpContext = createContext<ListJump | null>(null);
