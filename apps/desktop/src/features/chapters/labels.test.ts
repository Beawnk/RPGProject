import { describe, expect, it } from "vitest";
import { makeChapter } from "@/test/fixtures";
import { chapterName, storyNotice } from "./labels";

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
});
