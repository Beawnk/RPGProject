import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Seat, TableEvent, Version, Versions } from "@rpg/core";
import { Provider } from "react-redux";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ConversationPanel } from "@/features/conversation/ConversationPanel";
import { FeedList } from "@/features/feed/FeedList";
import { StoryTabs } from "@/features/feed/StoryTabs";
import { ApiError, getVersions } from "@/services/api";
import { makeStore } from "@/store/store";
import { chaptersUpdated, eventsReceived, snapshotLoaded } from "@/store/tableSlice";
import {
	makeChapter,
	makeChapterList,
	makeEdit,
	makeEvent,
	makeSeat,
	makeSeatList,
	makeSnapshot,
} from "@/test/fixtures";

vi.mock("@/services/api", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/services/api")>();
	return { ...actual, getVersions: vi.fn() };
});

const getVersionsMock = vi.mocked(getVersions);
/** Reads the test answers by hand, in the order they were made. */
let reads: { resolve: (answer: Versions) => void; reject: (error: unknown) => void }[] = [];
beforeEach(() => {
	reads = [];
	getVersionsMock.mockReset();
	getVersionsMock.mockImplementation(
		() => new Promise((resolve, reject) => reads.push({ resolve, reject })),
	);
});

const seats: Seat[] = [
	makeSeat(),
	makeSeat({ id: "ana", role: "player", displayName: "Ana", joinedAt: 2 }),
	makeSeat({ id: "bia", role: "player", displayName: "Bia", joinedAt: 3 }),
];
const at = (minute: number) => new Date(2026, 11, 15, 14, minute).getTime();
const mine = makeEvent({ seq: 3, type: "action", seatId: "ana", body: "Um.", createdAt: at(1) });
const second = makeEdit(5, mine, "Dois.", at(2));
const third = makeEdit(6, mine, "Três.", at(3));
const version = ({ seq, blocks, createdAt }: TableEvent): Version => ({ seq, blocks, createdAt });
/** What the server answers: oldest first. */
const answer = (...events: TableEvent[]): Versions => ({ versions: events.map(version) });

/** The screen of `mySeatId`, with the session and the Conversa on it. */
function setup(events: TableEvent[] = [mine, second, third], mySeatId = "bia") {
	const store = makeStore();
	store.dispatch(snapshotLoaded(makeSnapshot({ mySeatId, seats: makeSeatList(seats), events })));
	const tableId = store.getState().table.tableId!;
	render(
		<Provider store={store}>
			<TooltipProvider>
				<StoryTabs tableId={tableId}>
					{(view) => <FeedList key={view.view} onOpenChapter={() => {}} {...view} />}
				</StoryTabs>
				<ConversationPanel tableId={tableId} shown />
			</TooltipProvider>
		</Provider>,
	);
	const receive = (...received: TableEvent[]) =>
		act(() => void store.dispatch(eventsReceived({ tableId, events: received })));
	return { store, tableId, receive, user: userEvent.setup() };
}

const mark = () => screen.getByRole("button", { name: "Mensagem editada. Ver versões" });
const dialog = () => screen.getByRole("dialog", { name: "Versões da mensagem" });
const skeletons = () => dialog().querySelectorAll('[data-slot="skeleton"]');
const headings = () =>
	within(dialog())
		.getAllByRole("heading", { level: 3 })
		.map((heading) => heading.textContent);
const texts = () =>
	within(dialog())
		.getAllByRole("article")
		.map((article) => article.querySelector("p")?.textContent);
const answerRead = (index: number, versions: Versions) =>
	act(async () => reads[index]!.resolve(versions));
const failRead = (index: number) => act(async () => reads[index]!.reject(new ApiError("network")));

const ERROR = "Não foi possível carregar as versões. Tente de novo.";

describe("VersionsDialog (D6, FEED-05, Phase 2 D-10)", () => {
	it("'editada' opens the versions: three lines while they load, then newest first", async () => {
		const { tableId, user } = setup();
		expect(screen.queryByRole("dialog")).toBeNull();
		expect(getVersionsMock).not.toHaveBeenCalled();
		await user.click(mark());
		expect(getVersionsMock).toHaveBeenCalledExactlyOnceWith(tableId, 3);
		expect(skeletons()).toHaveLength(3);

		await answerRead(0, answer(mine, second, third));
		expect(skeletons()).toHaveLength(0);
		expect(headings()).toEqual([
			"Versão atual · 15 de dezembro de 2026, 14:03",
			"Versão de 15 de dezembro de 2026, 14:02",
			"Original · 15 de dezembro de 2026, 14:01",
		]);
		expect(texts()).toEqual(["Três.", "Dois.", "Um."]);
		expect(dialog().querySelectorAll('[data-slot="separator"]')).toHaveLength(2);
	});

	it("one edit: the text of now and the original", async () => {
		const { user } = setup([mine, second]);
		await user.click(mark());
		await answerRead(0, answer(mine, second));
		expect(headings()).toEqual([
			"Versão atual · 15 de dezembro de 2026, 14:02",
			"Original · 15 de dezembro de 2026, 14:01",
		]);
	});

	it("says who can see them, has no visible title and one single way to close", async () => {
		const { user } = setup();
		await user.click(mark());
		expect(dialog()).toHaveAccessibleDescription(
			"Todo mundo que recebeu esta mensagem pode ver as versões anteriores.",
		);
		expect(screen.getByRole("heading", { name: "Versões da mensagem" })).toHaveClass("sr-only");
		await answerRead(0, answer(mine, second, third));
		const buttons = within(dialog()).getAllByRole("button");
		expect(buttons).toHaveLength(1);
		expect(buttons[0]).toHaveAccessibleName("Fechar versões");
		expect(buttons[0]).toHaveClass("size-11");
		await user.hover(buttons[0]!);
		expect(await screen.findByRole("tooltip")).toHaveTextContent("Fechar versões");
		await user.click(buttons[0]!);
		expect(screen.queryByRole("dialog")).toBeNull();
	});

	it("the focus starts on the texts, which scroll by themselves, and goes back to 'editada'", async () => {
		const { user } = setup();
		await user.click(mark());
		const area = within(dialog()).getByRole("region", { name: "Versões da mensagem" });
		expect(area).toHaveFocus();
		expect(area).toHaveClass("max-h-[70vh]", "overflow-y-auto");
		await answerRead(0, answer(mine, second, third));
		expect(area).toHaveFocus();
		// One Esc is enough.
		await user.keyboard("{Escape}");
		expect(screen.queryByRole("dialog")).toBeNull();
		expect(mark()).toHaveFocus();
	});

	it("an error says so, and 'Tentar de novo' reads again", async () => {
		const { user } = setup();
		await user.click(mark());
		await failRead(0);
		expect(within(dialog()).getByRole("alert")).toHaveTextContent(ERROR);
		expect(skeletons()).toHaveLength(0);
		await user.click(within(dialog()).getByRole("button", { name: "Tentar de novo" }));
		expect(within(dialog()).queryByRole("alert")).toBeNull();
		expect(skeletons()).toHaveLength(3);
		await answerRead(1, answer(mine, second, third));
		expect(texts()).toEqual(["Três.", "Dois.", "Um."]);
	});

	it("each opening reads them again", async () => {
		const { user } = setup();
		await user.click(mark());
		await answerRead(0, answer(mine, second, third));
		await user.keyboard("{Escape}");
		await user.click(mark());
		expect(skeletons()).toHaveLength(3);
		expect(getVersionsMock).toHaveBeenCalledTimes(2);
	});

	it("the text is plain, keeps its line breaks, and a long word wraps", async () => {
		const { user } = setup();
		const text = `<b>oi</b>\n${"a".repeat(300)}`;
		await user.click(mark());
		await answerRead(0, answer(makeEvent({ ...mine, body: text }), third));
		const paragraph = within(dialog()).getAllByRole("article")[1]!.querySelector("p");
		expect(paragraph?.textContent).toBe(text);
		expect(paragraph).toHaveClass("whitespace-pre-wrap", "wrap-anywhere", "text-base");
	});

	it("each version of two blocks draws them as the feed does, and nothing as HTML", async () => {
		const together = makeEvent({
			seq: 3,
			seatId: "ana",
			createdAt: at(1),
			blocks: [
				{ type: "action", text: "Encosto a mão na <b>porta</b>." },
				{ type: "speech", text: "Tem alguém aí?" },
			],
		});
		const edit = makeEvent({
			...together,
			seq: 5,
			type: "message.edited",
			blocks: [together.blocks[0]!, { type: "speech", text: "Quem está aí?" }],
			createdAt: at(2),
			targetSeq: 3,
		});
		const { user } = setup([together, edit]);
		await user.click(mark());
		await answerRead(0, answer(together, edit));
		const articles = within(dialog()).getAllByRole("article");
		expect(
			articles.map((article) => [...article.querySelectorAll("p")].map((p) => p.textContent)),
		).toEqual([
			["Encosto a mão na <b>porta</b>.", "Quem está aí?"],
			["Encosto a mão na <b>porta</b>.", "Tem alguém aí?"],
		]);
		for (const article of articles) {
			const [action, speech] = article.querySelectorAll("p");
			expect(action).toHaveClass("border-l-2", "border-dotted", "border-feed-action", "italic");
			expect(speech).toHaveClass("bg-bubble", "rounded-(--radius-bubble)");
			expect(action!.closest("div.flex-col")).toHaveClass("gap-2");
			expect(article.querySelector("b")).toBeNull();
			// No avatar and no label of type above the blocks.
			expect(within(article).queryByText("ação")).toBeNull();
			expect(article.querySelector('[data-slot="avatar"]')).toBeNull();
		}
	});

	it("a message of the Conversa shows its versions in its own size", async () => {
		const ooc = makeEvent({ ...mine, type: "ooc", chapterNumber: null });
		const edit = makeEdit(5, ooc, "Dois.", at(2));
		const { user } = setup([ooc, edit]);
		await user.click(mark());
		await answerRead(0, answer(ooc, edit));
		for (const article of within(dialog()).getAllByRole("article")) {
			expect(article.querySelector("p")).toHaveClass("text-sm");
		}
	});
});

describe("an edit that arrives with the versions open (UI-SPEC Edição chegando ao vivo)", () => {
	it("updates the list, and what is on screen stays until the answer", async () => {
		const { receive, tableId, user } = setup([mine, second]);
		await user.click(mark());
		await answerRead(0, answer(mine, second));
		receive(third);
		expect(getVersionsMock.mock.calls).toEqual([
			[tableId, 3],
			[tableId, 3],
		]);
		expect(skeletons()).toHaveLength(0);
		expect(texts()).toEqual(["Dois.", "Um."]);
		await answerRead(1, answer(mine, second, third));
		expect(texts()).toEqual(["Três.", "Dois.", "Um."]);
		expect(headings()[1]).toMatch(/^Versão de /);
	});

	it("a read from before the edit never takes the place of the newer one", async () => {
		const { receive, user } = setup([mine, second]);
		await user.click(mark());
		receive(third);
		await answerRead(1, answer(mine, second, third));
		await answerRead(0, answer(mine, second));
		expect(texts()).toEqual(["Três.", "Dois.", "Um."]);
	});

	it("when that read fails, the list stays with the error and the way to try again", async () => {
		const { receive, user } = setup([mine, second]);
		await user.click(mark());
		await answerRead(0, answer(mine, second));
		receive(third);
		await failRead(1);
		expect(within(dialog()).getByRole("alert")).toHaveTextContent(ERROR);
		expect(texts()).toEqual(["Dois.", "Um."]);
		await user.click(within(dialog()).getByRole("button", { name: "Tentar de novo" }));
		await answerRead(2, answer(mine, second, third));
		expect(within(dialog()).queryByRole("alert")).toBeNull();
		expect(texts()).toEqual(["Três.", "Dois.", "Um."]);
	});

	it("other messages, and edits of other messages, read nothing again", async () => {
		const other = makeEvent({ ...mine, seq: 4, seatId: "bia", body: "Outra." });
		const { receive, user } = setup([mine, other, second]);
		await user.click(mark());
		await answerRead(0, answer(mine, second));
		receive(makeEvent({ ...other, seq: 7, body: "Mais uma." }), makeEdit(8, other, "Outra!"));
		expect(getVersionsMock).toHaveBeenCalledTimes(1);
	});
});

describe("who can open the versions (FEED-05: whoever received the message)", () => {
	it.each(["gm", "ana", "bia"])("everybody at the table: %s", async (seatId) => {
		const { user } = setup([mine, second], seatId);
		await user.click(mark());
		await answerRead(0, answer(mine, second));
		expect(texts()).toEqual(["Dois.", "Um."]);
	});

	it.each(["ana", "bia", "gm"])("a whisper from Ana to Bia: %s", async (seatId) => {
		const whisper = { ...mine, audience: { kind: "whisper" as const, to: ["bia"] } };
		const edit = makeEdit(5, whisper, "Dois.", at(2));
		const { user } = setup([whisper, edit], seatId);
		if (seatId === "gm") await user.click(screen.getByRole("tab", { name: /Sussurros/ }));
		await user.click(mark());
		await answerRead(0, answer(whisper, edit));
		expect(texts()).toEqual(["Dois.", "Um."]);
	});

	it("also with the session closed, because it only reads", async () => {
		const { store, tableId, user } = setup();
		const chapters = makeChapterList([makeChapter({ closedAt: at(9) })], 2);
		act(() => void store.dispatch(chaptersUpdated({ tableId, chapters })));
		await user.click(mark());
		await answerRead(0, answer(mine, second, third));
		expect(texts()).toEqual(["Três.", "Dois.", "Um."]);
	});
});
