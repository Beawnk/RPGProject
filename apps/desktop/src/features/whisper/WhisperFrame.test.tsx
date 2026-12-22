import { render, screen } from "@testing-library/react";
import type { Seat, TableEvent } from "@rpg/core";
import { Provider } from "react-redux";
import { describe, expect, it } from "vitest";
import { ConversationItem } from "@/features/conversation/ConversationItem";
import { FeedItem } from "@/features/feed/FeedItem";
import { makeStore } from "@/store/store";
import { snapshotLoaded } from "@/store/tableSlice";
import { makeEvent, makeSeat, makeSeatList, makeSnapshot } from "@/test/fixtures";

const TABLE_ID = "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e";
const seats: Seat[] = [
	makeSeat(),
	makeSeat({ id: "ana", role: "player", displayName: "Ana" }),
	makeSeat({ id: "bia", role: "player", displayName: "Bia" }),
];

function whisper(overrides: Partial<TableEvent> = {}): TableEvent {
	return makeEvent({
		type: "narration",
		seatId: "gm",
		body: "Você ouve um passo.",
		audience: { kind: "whisper", to: ["ana"] },
		...overrides,
	});
}

function show(event: TableEvent, mySeatId: string) {
	const store = makeStore();
	store.dispatch(
		snapshotLoaded(
			makeSnapshot({
				table: { id: TABLE_ID, name: "A Sala Escura", createdAt: 1 },
				mySeatId,
				seats: makeSeatList(seats),
			}),
		),
	);
	const authorName = seats.find((seat) => seat.id === event.seatId)!.displayName;
	const Item = event.type === "ooc" ? ConversationItem : FeedItem;
	return render(
		<Provider store={store}>
			<Item event={event} authorName={authorName} />
		</Provider>,
	);
}

describe("WhisperFrame (UI-SPEC Mensagem sussurrada, D-02, D-03)", () => {
	it("a whispered narration is a narration inside the dashed outline, with the lock", () => {
		const { container } = show(whisper(), "ana");
		const article = screen.getByRole("article");
		expect(article).toHaveClass("border-dashed", "border-whisper-border", "bg-card");
		expect(container.querySelector("svg.lucide-lock")).not.toBeNull();
		expect(screen.getByText("Narração")).toBeInTheDocument();
		expect(screen.getByText("Você ouve um passo.")).toHaveClass("font-narration");
	});

	it.each(["action", "speech"] as const)("a whispered %s keeps its own look too", (type) => {
		show(whisper({ type, seatId: "ana", audience: { kind: "whisper", to: ["bia"] } }), "bia");
		expect(screen.getByRole("article")).toHaveClass("border-dashed", "p-2");
		expect(screen.getByText(type === "action" ? "ação" : "fala")).toBeInTheDocument();
		expect(screen.getByText("AN")).toBeInTheDocument();
	});

	it("a whisper of the Conversa has the same outline (D-07)", () => {
		show(whisper({ type: "ooc", chapterNumber: null }), "ana");
		expect(screen.getByRole("article")).toHaveClass("border-dashed", "p-2");
	});

	it.each([
		["the author", "gm", "Seu sussurro para Ana"],
		["the recipient", "ana", "Sussurro de Bea para você"],
	])("says who it is from and to for %s", (_who, me, sentence) => {
		show(whisper(), me);
		const article = screen.getByRole("article");
		// Screen readers hear it first in the article, once, as a full sentence.
		expect(article.firstElementChild).toHaveClass("sr-only");
		expect(article.firstElementChild).toHaveTextContent(new RegExp(`^${sentence}\\.$`));
		const seen = article.querySelector('p[aria-hidden="true"]');
		expect(seen).toHaveTextContent(new RegExp(`^${sentence}$`));
	});

	it("says it to a GM who was not chosen, without 'você'", () => {
		const event = whisper({
			type: "speech",
			seatId: "ana",
			audience: { kind: "whisper", to: ["bia"] },
		});
		show(event, "gm");
		expect(screen.getByText("Sussurro de Ana para Bia.")).toBeInTheDocument();
	});

	it("isolates each name in a bdi (IN-01)", () => {
		show(whisper({ audience: { kind: "whisper", to: ["ana", "bia"] } }), "ana");
		const line = screen.getByRole("article").querySelector('p[aria-hidden="true"]')!;
		const names = [...line.querySelectorAll("bdi")].map((name) => name.textContent);
		expect(names).toEqual(["Bea", "Bia"]);
	});

	it("a message for the table has no outline and no sentence", () => {
		show(makeEvent({ body: "Para todos." }), "ana");
		expect(screen.getByRole("article")).not.toHaveClass("border-dashed");
		expect(screen.queryByText(/sussurro/i)).toBeNull();
	});
});
