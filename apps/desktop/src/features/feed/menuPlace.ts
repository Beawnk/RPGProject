/** Never closer to an edge of the window than this (Phase 2.1 UI-SPEC "Toque"). */
export const MENU_MARGIN = 16;
/** Between the message and its menu. */
export const MENU_GAP = 8;

export interface Box {
	top: number;
	left: number;
	width: number;
	height: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/**
 * Where the copy of a held message and its menu go: the menu 8px below the message, at its start;
 * above it when there is no room below. Both move only as much as needed, and never come closer
 * than 16px to an edge. A message taller than the room shows its beginning, cut below (the height
 * returned), with the menu right after it: the menu is always whole.
 */
export function menuPlace({
	message,
	menu,
	viewport,
}: {
	/** Where the message is on screen, and its whole height. */
	message: Box;
	menu: { width: number; height: number };
	viewport: { width: number; height: number };
}): { message: Box; menu: { top: number; left: number } } {
	const bottom = viewport.height - MENU_MARGIN;
	const room = bottom - MENU_MARGIN - MENU_GAP - menu.height;
	const height = Math.min(message.height, room);
	const width = Math.min(message.width, viewport.width - 2 * MENU_MARGIN);
	const left = (size: number) =>
		clamp(message.left, MENU_MARGIN, viewport.width - MENU_MARGIN - size);
	const placed = (top: number, menuTop: number) => ({
		message: { top, left: left(width), width, height },
		menu: { top: menuTop, left: left(menu.width) },
	});
	const under = (top: number) => placed(top, top + height + MENU_GAP);
	const over = (top: number) => placed(top, top - MENU_GAP - menu.height);

	if (message.height > room) return under(MENU_MARGIN);
	// The highest and lowest place of the message with the menu below it, and with it above.
	const below = clamp(message.top, MENU_MARGIN, bottom - height - MENU_GAP - menu.height);
	if (below === message.top) return under(below);
	const above = clamp(message.top, MENU_MARGIN + menu.height + MENU_GAP, bottom - height);
	return Math.abs(above - message.top) < Math.abs(below - message.top) ? over(above) : under(below);
}
