import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { quotedMessages, wireEvent, type CurrentEvent, type StoredEvent } from "@rpg/core";
import { Provider } from "react-redux";
import { describe, expect, it } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { formatFullDateTime, formatTime } from "@/lib/format";
import { makeStore } from "@/store/store";
import { chaptersUpdated, eventsReceived, seatsUpdated, snapshotLoaded } from "@/store/tableSlice";
import {
	makeChapter,
	makeChapterList,
	makeCurrentEvent,
	makeEvent,
	makePage,
	makeSeat,
	makeSeatList,
	makeSnapshot,
	toStored,
} from "@/test/fixtures";
import { MESSAGE_ACTION_CLASS } from "./messageAction";
import { MessageItem } from "./MessageItem";

type MessageType = "narration" | "action" | "speech";

const NARRATION_FRAME = ["inset-ring-3", "inset-ring-frame", "shadow-(--glow-narration)"];

// Local date parts, so the expectations hold in any device time zone.
const CREATED_AT = new Date(2026, 11, 15, 14, 32).getTime();

function message(
	type: MessageType,
	body: string,
	overrides: Partial<CurrentEvent> = {},
): CurrentEvent {
	return makeCurrentEvent({
		seq: 3,
		seatId: "s1",
		createdAt: CREATED_AT,
		...overrides,
		type,
		body,
	});
}

/** The table with the message on screen, seen by `mySeatId` (nobody at first). */
function renderMessage(
	type: MessageType,
	body = "Texto da mensagem.",
	authorName = "Ana",
	{ mySeatId, ...overrides }: Partial<CurrentEvent> & { mySeatId?: string } = {},
) {
	const store = makeStore();
	if (mySeatId) {
		const seats = [makeSeat(), makeSeat({ id: "s1", role: "player", displayName: "Ana" })];
		store.dispatch(snapshotLoaded(makeSnapshot({ mySeatId, seats: makeSeatList(seats) })));
	}
	const view = render(
		<Provider store={store}>
			<MessageItem event={message(type, body, overrides)} authorName={authorName} />
		</Provider>,
	);
	return { ...view, store };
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

	it("narration for the table: a frame drawn inside and the glow (D-01)", () => {
		const { container } = renderMessage("narration");
		expect(container.querySelector("article")).toHaveClass(...NARRATION_FRAME, "rounded-lg");
		expect(container.querySelector("article")).not.toHaveClass("border-dashed");
	});

	it("whispered narration: the dashed outline takes the place of frame and glow (D-01)", () => {
		const { container } = renderMessage("narration", "Só você ouve.", "Bea", {
			audience: { kind: "whisper", to: ["s1"] },
		});
		const article = container.querySelector("article");
		expect(article).toHaveClass("border", "border-dashed", "border-whisper-border", "bg-card");
		for (const name of NARRATION_FRAME) expect(article).not.toHaveClass(name);
	});

	it("action: avatar initials, Footprints + 'ação', italic text with the action rule", () => {
		const { container } = renderMessage("action", "Abro a porta devagar.", "Ana Clara");
		expect(screen.getByText("ação")).toBeInTheDocument();
		expect(screen.getByText("ação").parentElement).toHaveClass("text-feed-action");
		expect(container.querySelector("svg.lucide-footprints")).not.toBeNull();
		expect(screen.getByText("AC")).toBeInTheDocument();
		const body = screen.getByText("Abro a porta devagar.");
		expect(body).toHaveClass("italic", "border-l-2", "border-dotted", "border-feed-action");
	});

	it("speech: avatar, MessageCircle + 'fala' and a balloon whose quotes come from CSS", () => {
		const { container } = renderMessage("speech", "Quem está aí?");
		expect(screen.getByText("fala")).toBeInTheDocument();
		expect(screen.getByText("fala").parentElement).toHaveClass("text-feed-speech");
		expect(container.querySelector("svg.lucide-message-circle")).not.toBeNull();
		const body = screen.getByText("Quem está aí?");
		expect(body).toHaveClass("bg-bubble", "rounded-(--radius-bubble)", "shadow-(--shadow-bubble)");
		expect(body).not.toHaveClass("bg-secondary", "rounded-lg");
		expect(body.textContent).toBe("Quem está aí?");
		expect(container.textContent).not.toMatch(/[“”"]/);
	});

	it.each(["action", "speech"] as const)(
		"%s: the avatar has the color of its author's seat (D-14)",
		(type) => {
			const { store } = renderMessage(type, "Oi.", "Ana", { mySeatId: "gm" });
			const avatar = () => screen.getByText("AN");
			expect(avatar()).toHaveClass("bg-avatar-2", "text-avatar-2-ink", "rounded-md");
			expect(avatar()).toHaveClass("text-sm", "font-semibold");
			expect(avatar()).toHaveClass("inset-ring-3", "inset-ring-avatar-edge");
			expect(avatar()).not.toHaveClass("bg-secondary", "bg-muted", "rounded-full");
			expect(avatar().parentElement).toHaveClass("size-8", "rounded-md");
			expect(avatar().parentElement).not.toHaveClass("rounded-full");

			// Somebody who sat down before Ana takes the first color: hers is the next one.
			const seats = [
				makeSeat(),
				makeSeat({ id: "s1", role: "player", displayName: "Ana", joinedAt: 3 }),
				makeSeat({ id: "s0", role: "player", displayName: "Caio", joinedAt: 2 }),
			];
			act(() => {
				const { tableId } = store.getState().table;
				store.dispatch(seatsUpdated({ tableId: tableId!, seats: makeSeatList(seats, 2) }));
			});
			expect(avatar()).toHaveClass("bg-avatar-3", "text-avatar-3-ink");
			expect(avatar()).not.toHaveClass("bg-avatar-2");
		},
	);

	it("a message drawn before the seats arrive has the first player color", () => {
		renderMessage("action");
		expect(screen.getByText("AN")).toHaveClass("bg-avatar-2", "text-avatar-2-ink");
	});

	it.each(["narration", "action", "speech"] as const)(
		"%s: the author's name is isolated in a bdi (IN-01)",
		(type) => {
			renderMessage(type, "Texto.", "דנה");
			expect(screen.getByText("דנה").tagName).toBe("BDI");
		},
	);

	it("a message for the table has no whisper outline (D-03)", () => {
		for (const type of ["narration", "action", "speech"] as const) {
			const { container, unmount } = renderMessage(type);
			expect(container.querySelector("article")).not.toHaveClass("border-dashed");
			expect(container).not.toHaveTextContent(/sussurro/i);
			unmount();
		}
	});

	it("draws every block, in order, each by its own type (FEED-10, Phase 2.1 D-01)", () => {
		const blocks = [
			{ type: "action" as const, text: "Abro a porta." },
			{ type: "speech" as const, text: "<b>Oi?</b>" },
			{ type: "action" as const, text: "Entro." },
		];
		const { container } = render(
			<Provider store={makeStore()}>
				<MessageItem event={makeCurrentEvent({ seatId: "s1", blocks })} authorName="Ana" />
			</Provider>,
		);
		const drawn = [...container.querySelectorAll("p")];
		expect(drawn.map((block) => block.textContent)).toEqual(blocks.map(({ text }) => text));
		for (const i of [0, 2]) expect(drawn[i]).toHaveClass("italic", "border-dotted");
		expect(drawn[1]).toHaveClass("bg-bubble");
		expect(drawn[1]).not.toHaveClass("italic");
		expect(container.querySelectorAll("article")).toHaveLength(1);
	});

	it("icons are decorative: the written label carries the type", () => {
		const { container } = renderMessage("action");
		for (const svg of container.querySelectorAll("svg")) {
			expect(svg).toHaveAttribute("aria-hidden", "true");
		}
	});

	it("time: ISO dateTime, no native title and not a Tab stop (IN-53, author 2026-12-17)", () => {
		const { container } = renderMessage("narration");
		const time = container.querySelector("time");
		expect(time).not.toBeNull();
		expect(time).toHaveAttribute("dateTime", new Date(CREATED_AT).toISOString());
		expect(time).not.toHaveAttribute("title");
		expect(time).not.toHaveAttribute("tabindex");
	});

	it("time: sighted users see HH:MM, screen readers read the full pt-BR date", () => {
		const { container } = renderMessage("narration");
		const time = container.querySelector("time");
		const short = time?.querySelector('[aria-hidden="true"]');
		const full = time?.querySelector(".sr-only");
		expect(short).toHaveTextContent(formatTime(CREATED_AT));
		expect(full).toHaveTextContent(formatFullDateTime(CREATED_AT));
		expect(full).toHaveTextContent("15 de dezembro de 2026, 14:32");
	});

	it("time: hovering shows exactly one tip, with the full date", async () => {
		const user = userEvent.setup();
		const { container } = renderMessage("narration");
		const time = container.querySelector("time");
		expect(time).not.toBeNull();
		await user.hover(time as HTMLElement);
		const tips = await screen.findAllByRole("tooltip");
		expect(tips).toHaveLength(1);
		expect(tips[0]).toHaveTextContent("15 de dezembro de 2026, 14:32");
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

describe("MessageItem edits (FEED-05, UI-SPEC Edição)", () => {
	const EDITED_AT = new Date(2026, 11, 16, 9, 5).getTime();
	const mark = () => screen.queryByRole("button", { name: "Mensagem editada. Ver versões" });
	const pencil = () => screen.queryByRole("button", { name: "Editar mensagem" });
	const copy = () => screen.queryByRole("button", { name: "Copiar texto" });

	it.each(["narration", "action", "speech"] as const)(
		"%s: everybody sees 'editada' after the time, with when it was in the Tooltip",
		async (type) => {
			const { container } = renderMessage(type, "Novo.", "Ana", { editedAt: EDITED_AT });
			expect(mark()).toHaveTextContent("editada");
			expect(container.querySelector("header")).toHaveTextContent(/14:32.*·\s*editada$/);
			await userEvent.setup().hover(mark()!);
			expect(await screen.findByRole("tooltip")).toHaveTextContent(
				"Editada em 16 de dezembro de 2026, 09:05",
			);
		},
	);

	it("a message never edited has no mark", () => {
		renderMessage("action");
		expect(mark()).toBeNull();
	});

	it("only my message has the pencil, 32px and 44px on touch", async () => {
		renderMessage("action", "Meu.", "Ana", { mySeatId: "s1" });
		expect(pencil()).toHaveClass("size-8", "pointer-coarse:size-11");
		await userEvent.setup().hover(pencil()!);
		expect(await screen.findByRole("tooltip")).toHaveTextContent("Editar");
	});

	it("the pencil is an action of the message: shown by mouse, keyboard or a finger that holds", () => {
		renderMessage("action", "Meu.", "Ana", { mySeatId: "s1" });
		// jsdom applies no CSS: the shared class is the contract, and it needs the MessageArticle.
		expect(pencil()).toHaveClass(...MESSAGE_ACTION_CLASS.split(" "));
		expect(pencil()).toHaveAttribute("data-message-action");
		expect(pencil()?.closest("article")).not.toBeNull();
	});

	it("the pencil's tip does not come with the focus that an ended edit gives back", async () => {
		renderMessage("action", "Meu.", "Ana", { mySeatId: "s1" });
		act(() => pencil()!.focus());
		await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
		expect(pencil()).toHaveFocus();
		expect(screen.queryByRole("tooltip")).toBeNull();
	});

	it("'Copiar texto' goes along with the pencil", () => {
		renderMessage("action", "Meu.", "Ana", { mySeatId: "s1" });
		expect(copy()).not.toBeNull();
	});

	it("not the message of somebody else, not even for the GM", () => {
		renderMessage("action", "Da Ana.", "Ana", { mySeatId: "gm" });
		expect(pencil()).toBeNull();
	});

	it("a message with no action has no copy: a finger still selects its text as usual", () => {
		const { store } = renderMessage("action", "Da Ana.", "Ana", { mySeatId: "gm" });
		expect(copy()).not.toBeNull();
		// Somebody else's, in a session that closed: nothing to edit and nothing to answer.
		act(() => {
			const chapters = makeChapterList([makeChapter({ closedAt: 5 })], 2);
			store.dispatch(chaptersUpdated({ tableId: store.getState().table.tableId!, chapters }));
		});
		expect(pencil()).toBeNull();
		expect(copy()).toBeNull();
	});

	it("goes away when the session closes and comes back when it reopens", () => {
		const { store } = renderMessage("speech", "Oi", "Ana", { mySeatId: "s1" });
		const { tableId } = store.getState().table;
		const push = (revision: number, closedAt: number | null) =>
			act(() => {
				const chapters = makeChapterList([makeChapter({ closedAt })], revision);
				store.dispatch(chaptersUpdated({ tableId: tableId!, chapters }));
			});
		expect(pencil()).not.toBeNull();
		push(2, 5);
		expect(pencil()).toBeNull();
		push(3, null);
		expect(pencil()).not.toBeNull();
	});
});

describe("MessageItem that answers another one (FEED-11, Phase 2.1 D-08)", () => {
	const original = makeEvent({
		seq: 2,
		seatId: "s1",
		blocks: [
			{ type: "action", text: "Encosto a mão na porta." },
			{ type: "speech", text: "Tem alguém aí?" },
		],
	});
	const seats = [makeSeat(), makeSeat({ id: "s1", role: "player", displayName: "Ana" })];

	/** The answer on screen; `events` is what the window holds. */
	function renderAnswer(event: CurrentEvent, mySeatId = "gm", events = [original, event]) {
		const store = makeStore();
		const story = { chapterNumber: 1, page: makePage(events, { hasMoreBefore: true }) };
		store.dispatch(
			snapshotLoaded(makeSnapshot({ mySeatId, seats: makeSeatList(seats), headSeq: 9, story })),
		);
		const view = render(
			<Provider store={store}>
				<MessageItem event={event} authorName="Bea" />
			</Provider>,
		);
		return { ...view, store, tableId: store.getState().table.tableId! };
	}
	const answer = makeCurrentEvent({ seq: 3, body: "Silêncio.", answers: original });
	const citation = (container: HTMLElement) =>
		container.querySelector("header")!.nextElementSibling!;
	const drawn = (container: HTMLElement) => citation(container).querySelector(".truncate");

	it.each(["narration", "speech"] as const)(
		"%s: the name and the excerpt in one line, between the header and the first block",
		(type) => {
			const event = makeCurrentEvent({ seq: 3, type, body: "Silêncio.", answers: original });
			const { container } = renderAnswer(event);
			const line = citation(container);
			expect(line.nextElementSibling).toHaveTextContent("Silêncio.");
			expect(line).toHaveClass("h-8", "max-w-full", "bg-card", "border-frame");
			expect(drawn(container)).toHaveTextContent(
				/^Ana ?Encosto a mão na porta. “Tem alguém aí\?”$/,
			);
			expect(drawn(container)!.querySelector("bdi")).toHaveTextContent("Ana");
			expect(line.querySelector(".sr-only")).toHaveTextContent(
				"Em resposta a Ana: Encosto a mão na porta. “Tem alguém aí?”",
			);
		},
	);

	it("my own message is quoted as 'Você'", () => {
		const { container } = renderAnswer(answer, "s1");
		expect(drawn(container)!.querySelector("bdi")).toHaveTextContent(/^Você$/);
		expect(citation(container).querySelector(".sr-only")).toHaveTextContent(
			/^Em resposta a você: Encosto a mão na porta\./,
		);
	});

	it.each([
		["in the window", [original, answer]],
		["out of the window", [answer]],
	])("the original edited live, %s: the new text in the same place", (_where, events) => {
		const { container, store, tableId } = renderAnswer(answer, "gm", events);
		const before = citation(container);
		const edit = makeEvent({
			...original,
			seq: 10,
			type: "message.edited",
			blocks: [
				{ type: "action", text: "Encosto o ouvido na porta." },
				{ type: "speech", text: "Tem alguém aí?" },
			],
			targetSeq: original.seq,
		});
		act(() => void store.dispatch(eventsReceived({ tableId, events: [edit] })));
		expect(citation(container)).toBe(before);
		expect(before).toHaveTextContent(/Encosto o ouvido na porta\. “Tem alguém aí\?”$/);
		expect(before).not.toHaveTextContent(/a mão|editada/);
	});

	it("the name follows a rename", () => {
		const { container, store, tableId } = renderAnswer(answer);
		const renamed = makeSeatList([seats[0]!, { ...seats[1]!, displayName: "Ana Clara" }], 2);
		act(() => void store.dispatch(seatsUpdated({ tableId, seats: renamed })));
		expect(drawn(container)!.querySelector("bdi")).toHaveTextContent("Ana Clara");
	});

	it("while the answer is edited, what it answers stays, and no box holds it", async () => {
		const { container } = renderAnswer(answer);
		await userEvent.setup().click(screen.getByRole("button", { name: "Editar mensagem" }));
		const boxes = screen.getAllByRole<HTMLTextAreaElement>("textbox");
		expect(boxes.map((box) => box.value)).toEqual(["Silêncio."]);
		expect(drawn(container)).toHaveTextContent("Encosto a mão na porta.");
		expect(citation(container).nextElementSibling).toContainElement(boxes[0]!);
	});

	it("no original, one not received, and no answer at all are the very same page (backstop)", () => {
		const said = { seq: 3, body: "Silêncio." };
		const viewer = { id: "s2", role: "player" as const };
		const whisper = { ...original, audience: { kind: "whisper" as const, to: ["gm"] } };
		const stored = toStored(makeEvent(said), original.seq);
		const asCurrent = (quoted: StoredEvent[]) =>
			makeCurrentEvent(wireEvent(stored, quotedMessages(quoted), viewer));

		const [missing, hidden, common] = [
			asCurrent([]),
			asCurrent([toStored(whisper, null)]),
			makeCurrentEvent(said),
		].map((event) => {
			const { container, unmount } = renderAnswer(event, "s2", [event]);
			const html = container.outerHTML;
			unmount();
			return html;
		});
		expect(common).toContain("Silêncio.");
		expect(missing).toBe(common);
		expect(hidden).toBe(common);
		// "Responder" is the option of every message; nothing says that this one is an answer.
		expect(common).not.toMatch(/resposta|citação/i);
	});
});

describe("MessageItem with several blocks (FEED-10, Phase 2.1 D-04)", () => {
	const BLOCKS: CurrentEvent["blocks"] = [
		{ type: "action", text: "Encosto a mão na porta." },
		{ type: "speech", text: "Tem alguém aí?" },
		{ type: "action", text: "Sem resposta, empurro." },
	];

	function renderBlocks(blocks = BLOCKS) {
		return render(
			<Provider store={makeStore()}>
				<MessageItem event={makeCurrentEvent({ seatId: "s1", blocks })} authorName="Ana" />
			</Provider>,
		);
	}

	it("one article, one header that says each type once, and the blocks in order", () => {
		const { container } = renderBlocks();
		expect(container.querySelectorAll("article")).toHaveLength(1);
		expect(screen.getAllByText("Ana")).toHaveLength(1);
		expect(screen.getAllByText("ação")).toHaveLength(1);
		expect(screen.getAllByText("fala")).toHaveLength(1);
		const texts = [...container.querySelectorAll("p")].map((block) => block.textContent);
		expect(texts).toEqual(["Encosto a mão na porta.", "Tem alguém aí?", "Sem resposta, empurro."]);
	});

	it("says each block by name to a screen reader, inside a column of its own", () => {
		const { container } = renderBlocks();
		const names = [...container.querySelectorAll("article div.flex-col > div > .sr-only")];
		expect(names.map((el) => el.textContent)).toEqual(["Ação:", "Fala:", "Ação:"]);
		expect(names[0]!.parentElement!.parentElement).toHaveClass("relative", "flex-col", "gap-2");
	});

	it("keeps two blocks of the same type apart, and the header says the type once", () => {
		const { container } = renderBlocks([BLOCKS[0]!, BLOCKS[2]!]);
		expect(container.querySelectorAll("p.border-dotted")).toHaveLength(2);
		expect(screen.getAllByText("ação")).toHaveLength(1);
		expect(screen.queryByText("fala")).toBeNull();
	});

	it("has the pencil like a message of one block, since each text gets its box", () => {
		const store = makeStore();
		store.dispatch(
			snapshotLoaded(
				makeSnapshot({
					mySeatId: "s1",
					seats: makeSeatList([makeSeat({ id: "s1", role: "player", displayName: "Ana" })]),
					events: [],
				}),
			),
		);
		render(
			<Provider store={store}>
				<TooltipProvider>
					<MessageItem
						event={makeCurrentEvent({ seatId: "s1", blocks: BLOCKS })}
						authorName="Ana"
					/>
				</TooltipProvider>
			</Provider>,
		);
		expect(screen.getByRole("button", { name: "Editar mensagem" })).toBeInTheDocument();
	});

	it("one block has no hidden name", () => {
		renderBlocks([BLOCKS[0]!]);
		expect(screen.queryByText("Ação:")).toBeNull();
	});
});
