import { render, screen } from "@testing-library/react";
import type { TableEvent } from "@rpg/core";
import { describe, expect, it } from "vitest";
import { formatFullDateTime, formatTime } from "@/lib/format";
import { MessageItem } from "./MessageItem";

type MessageType = "narration" | "action" | "speech";

// Local date parts, so the expectations hold in any device time zone.
const CREATED_AT = new Date(2026, 11, 15, 14, 32).getTime();

function message(type: MessageType, body: string): TableEvent & { type: MessageType } {
	return { seq: 3, type, seatId: "s1", body, createdAt: CREATED_AT };
}

function renderMessage(type: MessageType, body = "Texto da mensagem.", authorName = "Ana") {
	return render(<MessageItem event={message(type, body)} authorName={authorName} />);
}

describe("MessageItem anatomy (UI-SPEC, D-08)", () => {
	it("narration: wide card with ScrollText + 'Narração', the GM's name and no avatar", () => {
		const { container } = renderMessage("narration", "A porta range.", "Bea");
		expect(screen.getByText("Narração")).toBeInTheDocument();
		expect(screen.getByText("Narração").parentElement).toHaveClass("text-feed-narration");
		expect(container.querySelector("svg.lucide-scroll-text")).not.toBeNull();
		expect(screen.getByText("Bea")).toBeInTheDocument();
		expect(screen.queryByText("BE")).toBeNull();
		expect(container.querySelector("article")).toHaveClass("bg-card");
		expect(screen.getByText("A porta range.")).toHaveClass("font-narration");
	});

	it("action: avatar initials, Footprints + 'ação', italic text with the action rule", () => {
		const { container } = renderMessage("action", "Abro a porta devagar.", "Ana Clara");
		expect(screen.getByText("ação")).toBeInTheDocument();
		expect(screen.getByText("ação").parentElement).toHaveClass("text-feed-action");
		expect(container.querySelector("svg.lucide-footprints")).not.toBeNull();
		expect(screen.getByText("AC")).toBeInTheDocument();
		const body = screen.getByText("Abro a porta devagar.");
		expect(body).toHaveClass("italic", "border-l-2", "border-feed-action");
	});

	it("speech: avatar, MessageCircle + 'fala' and a balloon whose quotes come from CSS", () => {
		const { container } = renderMessage("speech", "Quem está aí?");
		expect(screen.getByText("fala")).toBeInTheDocument();
		expect(screen.getByText("fala").parentElement).toHaveClass("text-feed-speech");
		expect(container.querySelector("svg.lucide-message-circle")).not.toBeNull();
		const body = screen.getByText("Quem está aí?");
		expect(body).toHaveClass("bg-secondary");
		expect(body.textContent).toBe("Quem está aí?");
		expect(container.textContent).not.toMatch(/[“”"]/);
	});

	it("icons are decorative: the written label carries the type", () => {
		const { container } = renderMessage("action");
		for (const svg of container.querySelectorAll("svg")) {
			expect(svg).toHaveAttribute("aria-hidden", "true");
		}
	});

	it("shows HH:MM with the full pt-BR date in the title and an ISO dateTime", () => {
		const { container } = renderMessage("narration");
		const time = container.querySelector("time");
		expect(time).not.toBeNull();
		expect(time).toHaveTextContent(formatTime(CREATED_AT));
		expect(time).toHaveAttribute("title", formatFullDateTime(CREATED_AT));
		expect(time).toHaveAttribute("title", "15 de dezembro de 2026, 14:32");
		expect(time).toHaveAttribute("dateTime", new Date(CREATED_AT).toISOString());
	});

	it("long text and long names wrap inside the column (plain text, pre-wrap)", () => {
		const url = `https://exemplo.com/${"a".repeat(300)}`;
		const name = "N".repeat(32);
		renderMessage("action", url, name);
		const body = screen.getByText(url);
		expect(body).toHaveClass("whitespace-pre-wrap", "wrap-anywhere");
		expect(body.querySelector("a")).toBeNull();
		expect(screen.getByText(name)).toHaveClass("min-w-0", "wrap-anywhere");
	});
});
