import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import { FloatingButton } from "./FloatingButton";
import type { FloatingFace } from "./scroll";

const onPress = vi.fn();
const listRef = createRef<HTMLDivElement>();

/** A list, its button and the composer after them. */
function screenWith(face: FloatingFace | null) {
	return (
		<>
			<div ref={listRef} role="log" tabIndex={-1} />
			{face && <FloatingButton face={face} listRef={listRef} onPress={onPress} />}
			<input />
		</>
	);
}
const button = () => screen.getByRole("button");

describe("FloatingButton (UI-SPEC Botão flutuante da lista)", () => {
	it("one place: centered, 16px above the composer, over the messages", () => {
		render(screenWith("end"));
		expect(button().parentElement).toHaveClass("absolute", "inset-x-0", "bottom-4", "z-10");
		expect(button()).toHaveClass("h-9", "rounded-full");
		expect(button().querySelector("svg")).toHaveAttribute("aria-hidden", "true");
	});

	it.each([
		["new", "Novas mensagens", "default"],
		["end", "Ir para o fim", "secondary"],
	] as const)("the face '%s' says '%s'", async (face, name, variant) => {
		onPress.mockReset();
		render(screenWith(face));
		expect(button()).toHaveAccessibleName(name);
		expect(button()).toHaveAttribute("data-variant", variant);
		await userEvent.setup().click(button());
		expect(onPress).toHaveBeenCalledTimes(1);
	});

	it("fades in once: another face takes its place at once, in the same button", () => {
		const { rerender } = render(screenWith("end"));
		const before = button();
		expect(before).toHaveClass("motion-safe:animate-in", "motion-safe:duration-150");
		expect(before).toHaveClass("transition-none");
		rerender(screenWith("new"));
		expect(button()).toBe(before);
	});

	it("gives the focus to the list when it goes away with it, and only then", () => {
		const { rerender } = render(screenWith("end"));
		button().focus();
		rerender(screenWith("new"));
		expect(button()).toHaveFocus();
		rerender(screenWith(null));
		expect(screen.getByRole("log")).toHaveFocus();

		rerender(screenWith("end"));
		const box = screen.getByRole("textbox");
		box.focus();
		rerender(screenWith(null));
		expect(box).toHaveFocus();
	});
});
