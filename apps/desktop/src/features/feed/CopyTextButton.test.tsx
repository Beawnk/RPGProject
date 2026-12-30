import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copyText } from "@/lib/clipboard";
import { COPIED_MS } from "@/features/invite/CopyButton";
import { CopyTextButton } from "./CopyTextButton";

vi.mock("@/lib/clipboard", () => ({ copyText: vi.fn() }));

const TEXT = "Primeira linha.\nSegunda linha.";
const FAILED = "Erro. Tente novamente.";
const button = () => screen.getByRole("button", { name: "Copiar texto" });
const press = () => act(async () => void fireEvent.click(button()));
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => {
	vi.useFakeTimers();
	vi.mocked(copyText).mockReset();
});
afterEach(() => void vi.useRealTimers());

describe("CopyTextButton", () => {
	it("is a message action that shows only on touch", () => {
		render(<CopyTextButton text={TEXT} />);
		expect(button()).toHaveAttribute("data-message-action");
		// Off the screen on touch, and back when the keyboard focuses it.
		expect(button()).toHaveClass(
			"hidden",
			"pointer-coarse:inline-flex",
			"pointer-coarse:not-focus-visible:sr-only",
		);
		expect(button()).not.toHaveClass("inline-flex");
	});

	it("copies the text as it was written and says so for 2 seconds after the last copy", async () => {
		vi.mocked(copyText).mockResolvedValue(true);
		render(<CopyTextButton text={TEXT} />);
		await press();
		expect(copyText).toHaveBeenCalledExactlyOnceWith(TEXT);
		expect(screen.getByText("Copiado!")).toBeInTheDocument();
		wait(COPIED_MS - 1);
		await press();
		wait(COPIED_MS - 1);
		expect(screen.getByText("Copiado!")).toBeInTheDocument();
		wait(1);
		expect(screen.queryByText("Copiado!")).toBeNull();
	});

	it("a refusal is written on screen, never 'Copiado!'", async () => {
		vi.mocked(copyText).mockResolvedValue(false);
		render(<CopyTextButton text={TEXT} />);
		await press();
		expect(screen.getByRole("alert")).toHaveTextContent(FAILED);
		expect(screen.queryByText("Copiado!")).toBeNull();
		wait(COPIED_MS);
		expect(screen.queryByRole("alert")).toBeNull();
	});
});
