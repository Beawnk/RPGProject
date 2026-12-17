import { render, screen } from "@testing-library/react";
import type { Seat, TableEvent } from "@rpg/core";
import { describe, expect, it } from "vitest";
import { FeedItem } from "./FeedItem";

const seats: Seat[] = [
	{ id: "gm", role: "gm", kind: "human", displayName: "Bea", joinedAt: 1 },
	{ id: "p1", role: "player", kind: "human", displayName: "Ana", joinedAt: 2 },
];

function event(type: TableEvent["type"], body: string, seatId = "p1"): TableEvent {
	return { seq: 7, type, seatId, body, createdAt: 1 };
}

describe("FeedItem (D-10)", () => {
	it("shows message text literally: a script tag is text, never an element", () => {
		const { container } = render(
			<FeedItem event={event("speech", "<script>alert(1)</script>")} seats={seats} />,
		);
		expect(screen.getByText("<script>alert(1)</script>")).toBeInTheDocument();
		expect(container.querySelector("script")).toBeNull();
	});

	it("keeps line breaks in the text (pre-wrap, no <br> injected)", () => {
		render(<FeedItem event={event("narration", "linha 1\nlinha 2", "gm")} seats={seats} />);
		const body = screen.getByText(
			(_content, element) => element?.textContent === "linha 1\nlinha 2",
		);
		expect(body).toHaveClass("whitespace-pre-wrap");
		expect(body.querySelector("br")).toBeNull();
	});

	it("shows the seat's current name for a message", () => {
		render(<FeedItem event={event("action", "Abro a porta.")} seats={seats} />);
		expect(screen.getByText("Ana")).toBeInTheDocument();
	});

	it("keeps system lines for table.created and member.joined", () => {
		render(<FeedItem event={event("member.joined", "")} seats={seats} />);
		expect(screen.getByText("Ana entrou na mesa.")).toBeInTheDocument();
	});
});
