import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { makeChapter } from "@/test/fixtures";
import { StoryNotice } from "./StoryNotice";

const closed = [
	makeChapter({ number: 1, closedAt: 2 }),
	makeChapter({ number: 2, openedAt: 3, closedAt: 4 }),
];

describe("StoryNotice (Phase 2 D-15, UI-SPEC 'Compositor da história fora de uma sessão aberta')", () => {
	it("GM, no session: tells them the story starts when they open Sessão 1, no buttons", () => {
		render(<StoryNotice role="gm" chapters={[]} onOpenChapter={() => {}} />);
		expect(screen.getByText("A história começa quando você abrir a Sessão 1.")).toBeInTheDocument();
		expect(screen.queryByRole("button")).toBeNull();
	});

	it("player, no session: points to the GM and the Conversa", () => {
		render(<StoryNotice role="player" chapters={[]} onOpenChapter={() => {}} />);
		expect(
			screen.getByText(
				"A história começa quando o mestre abrir a Sessão 1. Enquanto isso, use a Conversa.",
			),
		).toBeInTheDocument();
		expect(screen.queryByRole("button")).toBeNull();
	});

	it("GM, last session closed: says so and offers 'Abrir Sessão {n+1}', which opens D4", async () => {
		const onOpenChapter = vi.fn();
		render(<StoryNotice role="gm" chapters={closed} onOpenChapter={onOpenChapter} />);
		expect(
			screen.getByText("A Sessão 2 foi encerrada. Abra a próxima para o grupo voltar a escrever."),
		).toBeInTheDocument();
		await userEvent.setup().click(screen.getByRole("button", { name: "Abrir Sessão 3" }));
		expect(onOpenChapter).toHaveBeenCalledTimes(1);
	});

	it("player, last session closed: says the story continues when the GM opens the next one", () => {
		render(<StoryNotice role="player" chapters={closed} onOpenChapter={() => {}} />);
		expect(
			screen.getByText(
				"A Sessão 2 foi encerrada. A história continua quando o mestre abrir a próxima. Enquanto isso, use a Conversa.",
			),
		).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Abrir Sessão 3" })).toBeNull();
	});
});
