import { screen } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";

/**
 * Every line of an open menu, from top to bottom: the text of an item, or "—" for a separator. The
 * whole list, so an item that should not be there fails the test too.
 */
export function menuLines(menu: HTMLElement): string[] {
	const lines = menu.querySelectorAll('[role^="menuitem"], [role="separator"]');
	return [...lines].map((line) =>
		line.getAttribute("role") === "separator" ? "—" : line.textContent,
	);
}

/** Opens the only "⋯" of the screen, reads its lines and closes it again. */
export async function readAppMenu(user: UserEvent): Promise<string[]> {
	await user.click(screen.getByRole("button", { name: "Mais opções" }));
	const lines = menuLines(await screen.findByRole("menu"));
	await user.keyboard("{Escape}");
	return lines;
}

/** The first control the Tab key reaches in the page. */
export const firstControl = () => document.querySelector("a[href], button, input, textarea");
