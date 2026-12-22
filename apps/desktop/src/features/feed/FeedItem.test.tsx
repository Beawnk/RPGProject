import { render, screen } from "@testing-library/react";
import type { TableEvent } from "@rpg/core";
import { describe, expect, it } from "vitest";
import { FeedItem } from "./FeedItem";
import { makeEvent } from "@/test/fixtures";

function event(type: TableEvent["type"], body: string, seatId = "p1"): TableEvent {
	return makeEvent({ seq: 7, type, seatId, body });
}

describe("FeedItem (D-10)", () => {
	it("shows message text literally: a script tag is text, never an element", () => {
		const { container } = render(
			<FeedItem event={event("speech", "<script>alert(1)</script>")} authorName="Ana" />,
		);
		expect(screen.getByText("<script>alert(1)</script>")).toBeInTheDocument();
		expect(container.querySelector("script")).toBeNull();
	});

	it("keeps line breaks in the text (pre-wrap, no <br> injected)", () => {
		render(<FeedItem event={event("narration", "linha 1\nlinha 2", "gm")} authorName="Bea" />);
		const body = screen.getByText(
			(_content, element) => element?.textContent === "linha 1\nlinha 2",
		);
		expect(body).toHaveClass("whitespace-pre-wrap");
		expect(body.querySelector("br")).toBeNull();
	});

	it("shows the author name it receives for a message", () => {
		render(<FeedItem event={event("action", "Abro a porta.")} authorName="Ana" />);
		expect(screen.getByText("Ana")).toBeInTheDocument();
	});

	it("isolates the GM's name in the line of a reopened session (IN-01)", () => {
		const { container } = render(
			<FeedItem event={event("chapter.reopened", "", "gm")} authorName="דנה" />,
		);
		expect(container.querySelector("bdi")).toHaveTextContent(/^דנה$/);
		expect(container).toHaveTextContent(/^דנה reabriu a sessão · /);
	});

	it.each(["table.created", "member.joined", "ooc", "chapter.opened"] as const)(
		"draws nothing for %s: it is not part of the story (FEED-03, Phase 2 D-34)",
		(type) => {
			const { container } = render(<FeedItem event={event(type, "oi")} authorName="Ana" />);
			expect(container).toBeEmptyDOMElement();
		},
	);
});
