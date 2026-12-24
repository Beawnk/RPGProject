/** How long a finger rests on a message before its actions show (the usual long press). */
export const HOLD_MS = 500;
/** A resting finger trembles; past this it is dragging. */
export const HOLD_TOLERANCE_PX = 10;

export const MESSAGE_ACTION_SELECTOR = "[data-message-action]";

/**
 * For every control that acts on one message, today and later (author, 2026-12-24): hidden until a
 * mouse is over the message, the keyboard reaches the control, or a finger holds the message. Spread
 * `MESSAGE_ACTION` on the control and add `MESSAGE_ACTION_CLASS`; it must be inside a
 * MessageArticle. Hidden, it keeps its place, so nothing moves, and takes no press, so a finger
 * never hits what it cannot see.
 */
export const MESSAGE_ACTION = { "data-message-action": "" };
export const MESSAGE_ACTION_CLASS =
	"pointer-events-none opacity-0 focus-visible:pointer-events-auto focus-visible:opacity-100 pointer-fine:in-[article:hover]:pointer-events-auto pointer-fine:in-[article:hover]:opacity-100 in-data-held:pointer-events-auto in-data-held:opacity-100";
