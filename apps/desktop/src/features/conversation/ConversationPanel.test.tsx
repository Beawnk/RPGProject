import { act, render, screen, within } from "@testing-library/react";
import type { Seat, TableEvent } from "@rpg/core";
import { Provider } from "react-redux";
import { describe, expect, it } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { FeedList } from "@/features/feed/FeedList";
import { makeStore, type AppStore } from "@/store/store";
import { eventsReceived, snapshotLoaded } from "@/store/tableSlice";
import {
	makeChapterList,
	makeEvent,
	makePage,
	makeSeat,
	makeSeatList,
	makeSnapshot,
} from "@/test/fixtures";
import { ConversationPanel } from "./ConversationPanel";

const TABLE_ID = "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e";
const EMPTY_TITLE = "Conversa da mesa";
const seats: Seat[] = [
	makeSeat(),
	makeSeat({ id: "p1", role: "player", displayName: "Ana", joinedAt: 2 }),
];

const T0 = Date.now();
const outside = (seq: number, type: TableEvent["type"], seatId: string, body = "") =>
	makeEvent({ seq, type, seatId, body, createdAt: T0, chapterNumber: null });

const created = outside(1, "table.created", "gm");
const joined = outside(2, "member.joined", "p1");

function setup(events: TableEvent[] | null, withStory = false): AppStore {
	const store = makeStore();
	if (events) {
		store.dispatch(
			snapshotLoaded(
				makeSnapshot({
					table: { id: TABLE_ID, name: "A Sala Escura", createdAt: 1 },
					seats: makeSeatList(seats),
					events,
				}),
			),
		);
	}
	render(
		<Provider store={store}>
			<TooltipProvider>
				{withStory && <FeedList onOpenChapter={() => {}} />}
				<ConversationPanel tableId={TABLE_ID} />
			</TooltipProvider>
		</Provider>,
	);
	return store;
}

const conversation = () => screen.getByRole("log", { name: "Conversa da mesa" });

describe("ConversationPanel (FEED-03, UI-SPEC Conversa)", () => {
	it("shows two skeletons while the table opens, and no empty state", () => {
		setup(null);
		expect(screen.getByTestId("conversation-skeleton").children).toHaveLength(2);
		expect(screen.queryByRole("heading", { name: EMPTY_TITLE })).toBeNull();
	});

	it("empty: who created the table, then what goes here", () => {
		setup([created]);
		expect(conversation()).toHaveAttribute("aria-live", "polite");
		expect(conversation()).toHaveTextContent("Bea criou a mesa.");
		expect(screen.getByRole("heading", { name: EMPTY_TITLE })).toBeInTheDocument();
		expect(screen.getByText(/^Aqui é a conversa fora da história/)).toBeInTheDocument();
	});

	it("somebody joining is not a conversation yet: the empty state stays (D-34)", () => {
		setup([created, joined]);
		expect(conversation()).toHaveTextContent("Ana entrou na mesa.");
		expect(screen.getByRole("heading", { name: EMPTY_TITLE })).toBeInTheDocument();
	});

	it("a message shows author, time and text at 14px, with no avatar or type label", () => {
		setup([created, outside(3, "ooc", "p1", "Que horas\nhoje?")]);
		expect(screen.queryByRole("heading", { name: EMPTY_TITLE })).toBeNull();
		const article = screen.getByRole("article");
		expect(within(article).getByText("Ana")).toHaveClass("font-semibold");
		expect(article.querySelector("time")).not.toBeNull();
		expect(article.querySelector("p")).toHaveClass(
			"text-sm",
			"whitespace-pre-wrap",
			"wrap-anywhere",
		);
		expect(article.querySelector("p")?.textContent).toBe("Que horas\nhoje?");
		expect(article.querySelector('[data-slot="avatar"]')).toBeNull();
		expect(article.querySelector("svg")).toBeNull();
	});

	it("shows user text literally, never as HTML (T-02-03-02)", () => {
		setup([outside(3, "ooc", "p1", "<img src=x onerror=alert(1)>")]);
		expect(screen.getByText("<img src=x onerror=alert(1)>")).toBeInTheDocument();
		expect(conversation().querySelector("img")).toBeNull();
	});

	it("isolates every name in a bdi: system lines and message headers (IN-01)", () => {
		setup([created, joined, outside(3, "ooc", "p1", "oi")]);
		const names = [...conversation().querySelectorAll("bdi")].map((node) => node.textContent);
		expect(names).toEqual(["Bea", "Ana", "Ana"]);
	});

	it("has day dividers and no session line, even when older messages exist", () => {
		setup([created, outside(3, "ooc", "p1", "oi")]);
		expect(screen.getByText("Hoje")).toBeInTheDocument();
		expect(screen.queryByText(/^Sessão/)).toBeNull();
	});

	it("does not claim to be empty when only older messages are left out of the window", () => {
		const store = makeStore();
		store.dispatch(
			snapshotLoaded(
				makeSnapshot({
					table: { id: TABLE_ID, name: "A Sala Escura", createdAt: 1 },
					chapters: makeChapterList([], 0),
					conversation: makePage([joined], { hasMoreBefore: true }),
				}),
			),
		);
		render(
			<Provider store={store}>
				<TooltipProvider>
					<ConversationPanel tableId={TABLE_ID} />
				</TooltipProvider>
			</Provider>,
		);
		expect(screen.queryByRole("heading", { name: EMPTY_TITLE })).toBeNull();
	});
});

describe("the two channels never mix (FEED-03, D-34)", () => {
	it("a live Conversa message shows only in the Conversa, a story one only in the story", () => {
		const store = setup([created, joined], true);
		act(() => {
			store.dispatch(
				eventsReceived({
					tableId: TABLE_ID,
					events: [
						outside(3, "ooc", "p1", "fora da história"),
						makeEvent({ seq: 4, type: "narration", body: "dentro da história", createdAt: T0 }),
					],
				}),
			);
		});
		const story = screen.getByRole("log", { name: "Mensagens da mesa" });
		expect(story).toHaveTextContent("dentro da história");
		expect(story).not.toHaveTextContent("fora da história");
		expect(story).not.toHaveTextContent("Ana entrou na mesa.");
		expect(story).not.toHaveTextContent("Bea criou a mesa.");
		expect(conversation()).toHaveTextContent("fora da história");
		expect(conversation()).not.toHaveTextContent("dentro da história");
	});
});
