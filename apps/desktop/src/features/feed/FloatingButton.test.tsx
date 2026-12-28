import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import { FloatingButton } from "./FloatingButton";
import type { PageStatus } from "@/store/tableSlice";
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
		["back", "Voltar para a resposta", "secondary"],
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

	describe("the end that is not loaded yet", () => {
		const FAILED = "Erro. Tente novamente.";
		const end = (status: PageStatus) => (
			<FloatingButton face="end" status={status} listRef={listRef} onPress={onPress} />
		);

		it("on its way: three dots in place of the arrow, its text, and no second press", async () => {
			onPress.mockReset();
			const { rerender } = render(end("idle"));
			const before = button();
			expect(before.querySelector('[data-slot="loading-dots"]')).toBeNull();
			before.focus();
			rerender(end("loading"));
			expect(button()).toBe(before);
			expect(button()).toHaveAccessibleName("Indo para o fim…");
			expect(button()).toHaveAttribute("aria-disabled", "true");
			expect(button()).toHaveAttribute("aria-busy", "true");
			expect(button().querySelectorAll("svg")).toHaveLength(1);
			expect(button().querySelector('[data-slot="loading-dots"]')).toBeInTheDocument();
			// Not `disabled`: that would drop the focus.
			expect(button()).toHaveFocus();
			await userEvent.setup().click(button());
			expect(onPress).not.toHaveBeenCalled();
		});

		it("failed: the button says it, without an icon, and still works; an alert says what", async () => {
			onPress.mockReset();
			render(end("failed"));
			expect(button()).toHaveAccessibleName(FAILED);
			expect(button()).toHaveClass("whitespace-nowrap");
			expect(button().querySelector("svg")).toBeNull();
			expect(button()).not.toHaveAttribute("aria-disabled");
			const alert = screen.getByRole("alert");
			expect(alert).toHaveTextContent(/^Erro ao ir para o fim\. Tente novamente\.$/);
			expect(alert).toHaveClass("sr-only");
			await userEvent.setup().click(button());
			expect(onPress).toHaveBeenCalledTimes(1);
		});

		it("no alert while nothing failed", () => {
			const { rerender } = render(end("idle"));
			expect(screen.queryByRole("alert")).toBeNull();
			rerender(end("loading"));
			expect(screen.queryByRole("alert")).toBeNull();
		});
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
