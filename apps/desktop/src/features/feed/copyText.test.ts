import { describe, expect, it } from "vitest";
import { copyTextOf } from "./copyText";

describe("copyTextOf (Phase 2.1 UI-SPEC 'Copiar texto com vários blocos')", () => {
	it("gives the text of one block as it is, a speech without quotes", () => {
		expect(copyTextOf([{ type: "speech", text: "Quem está aí?" }])).toBe("Quem está aí?");
		expect(copyTextOf([{ type: "action", text: "Corro.\nMuito." }])).toBe("Corro.\nMuito.");
	});

	it("gives one paragraph per block, the speeches between curly quotes", () => {
		expect(
			copyTextOf([
				{ type: "action", text: "Encosto a mão na porta." },
				{ type: "speech", text: "Tem alguém aí?" },
				{ type: "action", text: "Empurro." },
			]),
		).toBe("Encosto a mão na porta.\n\n“Tem alguém aí?”\n\nEmpurro.");
	});

	it("has nothing to give for a message without blocks", () => {
		expect(copyTextOf([])).toBe("");
	});
});
