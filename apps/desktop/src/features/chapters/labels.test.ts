import { describe, expect, it } from "vitest";
import { makeChapter } from "@/test/fixtures";
import { chapterName } from "./labels";

describe("chapterName (Phase 2 D-14)", () => {
	it("numbers a session without a title", () => {
		expect(chapterName(makeChapter({ number: 3 }))).toBe("Sessão 3");
	});

	it("adds the title after a colon", () => {
		expect(chapterName(makeChapter({ number: 3, title: "O porão" }))).toBe("Sessão 3: O porão");
	});
});
