import { emptyFeedState } from "@rpg/core";
import { describe, expect, it } from "vitest";
import { makeChapter, makePage } from "@/test/fixtures";
import { chapterListState, chapterName, storyNotice } from "./labels";

describe("chapterName (Phase 2 D-14)", () => {
	it("numbers a session without a title", () => {
		expect(chapterName(makeChapter({ number: 3 }))).toBe("Sessão 3");
	});

	it("adds the title after a colon", () => {
		expect(chapterName(makeChapter({ number: 3, title: "O porão" }))).toBe("Sessão 3: O porão");
	});
});

describe("storyNotice (Phase 2 D-15, D-16)", () => {
	const one = makeChapter({ number: 1, closedAt: 2 });
	const two = makeChapter({ number: 2, openedAt: 3, closedAt: 4 });
	const both = { chapters: [one, two], viewedChapter: 2 };

	it("is null while a session is open: the composer shows", () => {
		const chapters = [one, { ...two, closedAt: null }];
		expect(storyNotice({ chapters, viewedChapter: 2, role: "gm" })).toBeNull();
		expect(storyNotice({ chapters, viewedChapter: 2, role: "player" })).toBeNull();
	});

	it("a table with no session: one sentence per role, and nothing to click", () => {
		const none = { chapters: [], viewedChapter: null };
		expect(storyNotice({ ...none, role: "gm" })).toEqual({
			text: "A história começa quando você abrir a Sessão 1.",
			buttons: [],
		});
		expect(storyNotice({ ...none, role: "player" })).toEqual({
			text: "A história começa quando o mestre abrir a Sessão 1. Enquanto isso, use a Conversa.",
			buttons: [],
		});
	});

	it("the last session closed: the GM opens the next one or reopens it", () => {
		expect(storyNotice({ ...both, role: "gm" })).toEqual({
			text: "A Sessão 2 foi encerrada. Abra a próxima para o grupo voltar a escrever.",
			buttons: [
				{ kind: "open", number: 3 },
				{ kind: "reopen", number: 2 },
			],
		});
	});

	it("the last session closed: the player asks for the next one, about that very closing", () => {
		expect(storyNotice({ ...both, role: "player" })).toEqual({
			text: "A Sessão 2 foi encerrada. A história continua quando o mestre abrir a próxima. Enquanto isso, use a Conversa.",
			buttons: [{ kind: "askNext", number: 2, closedAt: 4 }],
		});
	});

	it.each(["gm", "player"] as const)(
		"an old session with another one open: the way to it, for the %s too",
		(role) => {
			const chapters = [one, two, makeChapter({ number: 3, openedAt: 5 })];
			expect(storyNotice({ chapters, viewedChapter: 1, role })).toEqual({
				text: "Você está lendo a Sessão 1, já encerrada.",
				buttons: [{ kind: "goTo", number: 3 }],
			});
		},
	);

	it("an old session with none open: the GM has no button here, the last one has them", () => {
		expect(storyNotice({ ...both, viewedChapter: 1, role: "gm" })).toEqual({
			text: "A Sessão 1 foi encerrada. Abra a próxima para o grupo voltar a escrever.",
			buttons: [],
		});
	});

	it("an old session with none open: the player's request is still about the last closing", () => {
		expect(storyNotice({ ...both, viewedChapter: 1, role: "player" })).toEqual({
			text: "A Sessão 1 foi encerrada. A história continua quando o mestre abrir a próxima. Enquanto isso, use a Conversa.",
			buttons: [{ kind: "askNext", number: 2, closedAt: 4 }],
		});
	});
});

describe("chapterListState", () => {
	const loaded = { ...emptyFeedState, conversation: makePage() };

	it("waits for the opening of the table, and fails with it", () => {
		expect(chapterListState({ status: "loading", feed: emptyFeedState })).toBe("loading");
		expect(chapterListState({ status: "error", feed: emptyFeedState })).toBe("error");
		expect(chapterListState({ status: "ready", feed: loaded })).toBe("ready");
	});

	it("keeps the list on screen while the table is read again", () => {
		expect(chapterListState({ status: "loading", feed: loaded })).toBe("ready");
	});
});
