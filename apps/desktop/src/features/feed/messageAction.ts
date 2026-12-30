/** How long a finger rests on a message before its menu opens (the usual long press). */
export const HOLD_MS = 500;
/** A resting finger trembles; past this it is dragging. */
export const HOLD_TOLERANCE_PX = 10;

/**
 * For every control that acts on one message, today and later (author, 2026-12-24): hidden until a
 * mouse is over the message or the keyboard reaches the control. Spread `MESSAGE_ACTION` on the
 * control and add `MESSAGE_ACTION_CLASS`; it must be inside a MessageArticle. With a mouse, hidden,
 * it keeps its place, so nothing moves, and takes no press. On touch it leaves the screen without
 * leaving the page (Phase 2.1 D-12): the finger has the menu of a held message, and a screen reader
 * and the keyboard still find the control here.
 */
export const MESSAGE_ACTION = { "data-message-action": "" };
export const MESSAGE_ACTION_CLASS =
	"pointer-events-none opacity-0 focus-visible:pointer-events-auto focus-visible:opacity-100 pointer-fine:in-[article:hover]:pointer-events-auto pointer-fine:in-[article:hover]:opacity-100 pointer-coarse:not-focus-visible:sr-only";
