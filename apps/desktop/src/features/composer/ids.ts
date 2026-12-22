import type { Channel } from "@rpg/core";

/** DOM id of the story composer's box, so a dialog can hand the focus back to it (D4). */
export const STORY_COMPOSER_ID = "story-composer";

/** DOM id of the box of each composer, for "Responder em sussurro" to move the focus there. */
export const COMPOSER_IDS: Record<Channel, string> = {
	story: STORY_COMPOSER_ID,
	conversation: "conversation-composer",
};
