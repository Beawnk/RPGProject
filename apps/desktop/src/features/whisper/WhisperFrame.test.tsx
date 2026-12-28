import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
	applyEdits,
	channelOf,
	type Channel,
	type Chapter,
	type Seat,
	type TableEvent,
} from "@rpg/core";
import { Provider } from "react-redux";
import { describe, expect, it } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Composer } from "@/features/composer/Composer";
import { ConversationPanel } from "@/features/conversation/ConversationPanel";
import { FeedList } from "@/features/feed/FeedList";
import { ConversationItem } from "@/features/conversation/ConversationItem";
import { FeedItem } from "@/features/feed/FeedItem";
import { connectionChanged } from "@/store/connectionSlice";
import { makeStore } from "@/store/store";
import { showChapter, snapshotLoaded } from "@/store/tableSlice";
import {
	makeChapter,
	makeChapterList,
	makeEvent,
	makePage,
	makeSeat,
	makeSeatList,
	makeSnapshot,
	type EventInput,
} from "@/test/fixtures";

const TABLE_ID = "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e";
const seats: Seat[] = [
	makeSeat(),
	makeSeat({ id: "ana", role: "player", displayName: "Ana" }),
	makeSeat({ id: "bia", role: "player", displayName: "Bia" }),
];

function whisper(overrides: EventInput = {}): TableEvent {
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
	const Item = channelOf(event) === "conversation" ? ConversationItem : FeedItem;
	return render(
		<Provider store={store}>
			<Item event={applyEdits([event])[0]!} authorName={authorName} />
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

	it.each(["story", "conversation"] as const)(
		"an answer to a whisper, %s: who to whom, header, quote and blocks inside one outline",
		(place) => {
			const ooc = place === "conversation";
			const audience = { kind: "whisper" as const, to: ["ana"] };
			const original = whisper({ audience, ...(ooc && { type: "ooc", chapterNumber: null }) });
			const answer = whisper({
				seq: 2,
				seatId: "ana",
				audience: { kind: "whisper", to: ["gm"] },
				answers: original,
				type: undefined,
				body: undefined,
				chapterNumber: ooc ? null : 1,
				blocks: ooc
					? [{ type: "ooc", text: "Combinado." }]
					: [
							{ type: "action", text: "Paro." },
							{ type: "speech", text: "Eu também ouvi." },
						],
			});
			const { container } = show(answer, "gm");
			expect(container.querySelectorAll(".border-dashed")).toHaveLength(1);
			const article = screen.getByRole("article");
			expect(article).toHaveClass("border-dashed");
			const inOrder = [
				article.querySelector('p[aria-hidden="true"]')!,
				article.querySelector("time")!,
				within(article).getByText("Você ouve um passo."),
				...(ooc ? ["Combinado."] : ["Paro.", "Eu também ouvi."]).map((text) =>
					within(article).getByText(text, { exact: false }),
				),
			];
			expect(inOrder[0]).toHaveTextContent(/^Sussurro de Ana para você$/);
			for (const [i, element] of inOrder.slice(1).entries()) {
				const position = inOrder[i]!.compareDocumentPosition(element);
				expect(position & Node.DOCUMENT_POSITION_FOLLOWING, element.outerHTML).toBeTruthy();
			}
		},
	);

	it("a message for the table has no outline and no sentence", () => {
		show(makeEvent({ body: "Para todos." }), "ana");
		expect(screen.getByRole("article")).not.toHaveClass("border-dashed");
		expect(screen.queryByText(/sussurro/i)).toBeNull();
	});
});

/** The story and the Conversa side by side, as one seat sees them. */
function showTable(
	events: TableEvent[],
	mySeatId: string,
	{
		closed = false,
		people = seats,
		chapters = [makeChapter({ closedAt: closed ? 9 : null })],
		viewed,
	}: { closed?: boolean; people?: Seat[]; chapters?: Chapter[]; viewed?: number } = {},
) {
	const store = makeStore();
	store.dispatch(
		snapshotLoaded(
			makeSnapshot({
				table: { id: TABLE_ID, name: "A Sala Escura", createdAt: 1 },
				mySeatId,
				seats: makeSeatList(people),
				chapters: makeChapterList(chapters),
				events,
			}),
		),
	);
	if (viewed !== undefined) {
		const arg = { tableId: TABLE_ID, number: viewed };
		store.dispatch(showChapter.pending("request", arg));
		const read = makePage(events.filter((event) => event.chapterNumber === viewed));
		store.dispatch(showChapter.fulfilled(read, "request", arg));
	}
	store.dispatch(connectionChanged("open"));
	render(
		<Provider store={store}>
			<TooltipProvider>
				<FeedList onOpenChapter={() => {}} />
				{!closed && <Composer tableId={TABLE_ID} />}
				<ConversationPanel tableId={TABLE_ID} shown />
			</TooltipProvider>
		</Provider>,
	);
	const chosen = (channel: Channel) =>
		store.getState().composer.recipients[TABLE_ID]?.[channel] ?? [];
	return { chosen, user: userEvent.setup() };
}

const replyButtons = () => screen.queryAllByRole("button", { name: /^Responder/ });
const replyButton = () => replyButtons()[0];
const conversationBox = () => screen.getByRole("textbox", { name: "Mensagem na Conversa" });
const storyBox = () => screen.getByRole("textbox", { name: "O que sua personagem faz?" });

describe("answering a whisper (Phase 2.1 D-08, D-10)", () => {
	it("in the story: sets the story's destination and focuses the story's box", async () => {
		const event = whisper({ audience: { kind: "whisper", to: ["ana", "bia"] } });
		const { chosen, user } = showTable([event], "ana");
		await user.click(replyButton()!);
		expect(chosen("story")).toEqual(["gm", "bia"]);
		expect(chosen("conversation")).toEqual([]);
		expect(storyBox()).toHaveFocus();
	});

	it("in the Conversa: sets the Conversa's destination and focuses its box", async () => {
		const event = whisper({ type: "ooc", seatId: "bia", chapterNumber: null });
		const { chosen, user } = showTable([event], "ana");
		await user.click(replyButton()!);
		expect(chosen("conversation")).toEqual(["bia"]);
		expect(chosen("story")).toEqual([]);
		expect(conversationBox()).toHaveFocus();
	});

	it("a GM who was not chosen answers both people", async () => {
		const event = whisper({
			type: "speech",
			seatId: "ana",
			audience: { kind: "whisper", to: ["bia"] },
		});
		const { chosen, user } = showTable([event], "gm");
		await user.click(replyButton()!);
		expect(chosen("story")).toEqual(["ana", "bia"]);
	});

	it("the answer to my own whisper goes to its recipients", async () => {
		const { chosen, user } = showTable([whisper()], "gm");
		await user.click(screen.getByRole("button", { name: "Responder à sua mensagem" }));
		expect(chosen("story")).toEqual(["ana"]);
	});

	it("'Responder em sussurro' is gone: a whisper has the same option as any message", () => {
		showTable([whisper()], "ana");
		expect(screen.queryByText("Responder em sussurro")).toBeNull();
		expect(replyButtons()).toEqual([screen.getByRole("button", { name: "Responder a Bea" })]);
	});

	it("does not show when nobody would be left to answer", () => {
		const people = seats.map((seat) =>
			seat.id === "bia" ? { ...seat, status: "inactive" as const } : seat,
		);
		showTable([whisper({ type: "speech", seatId: "bia" })], "ana", { people });
		expect(screen.getByText("Sussurro de Bia para você.")).toBeInTheDocument();
		expect(replyButtons()).toEqual([]);
	});

	it("needs an open session in the story, and none in the Conversa", () => {
		showTable(
			[whisper(), whisper({ seq: 2, type: "ooc", chapterNumber: null, body: "Combinamos aqui." })],
			"ana",
			{ closed: true },
		);
		expect(screen.getAllByText("Sussurro de Bea para você.")).toHaveLength(2);
		const conversation = screen.getByRole("log", { name: "Conversa da mesa" });
		expect(replyButtons()).toEqual([
			within(conversation).getByRole("button", { name: "Responder a Bea" }),
		]);
	});

	it("does not show in an old session while another one is open (WR-03)", () => {
		const chapters = [makeChapter({ closedAt: 9 }), makeChapter({ number: 2, openedAt: 10 })];
		showTable([whisper(), whisper({ seq: 2, chapterNumber: 2 })], "ana", { chapters, viewed: 1 });
		expect(screen.getByText("Sussurro de Bea para você.")).toBeInTheDocument();
		expect(replyButtons()).toEqual([]);
	});
});

describe("a whisper between other people (D-04)", () => {
	it("leaves no row, counter or text for who only got the public events, even with seq gaps", () => {
		showTable(
			[
				makeEvent({ seq: 2, body: "A porta range." }),
				makeEvent({ seq: 5, body: "Silêncio." }),
				makeEvent({ seq: 6, type: "ooc", chapterNumber: null, body: "Já volto" }),
				makeEvent({ seq: 9, type: "ooc", chapterNumber: null, body: "Voltei" }),
			],
			"ana",
		);
		expect(screen.getAllByRole("article")).toHaveLength(4);
		expect(document.body).not.toHaveTextContent(/sussurr/i);
		expect(document.body.querySelector(".border-dashed, svg.lucide-lock")).toBeNull();
	});
});
