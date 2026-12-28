import type { Seat } from "@rpg/core";
import { describe, expect, it } from "vitest";
import { makeEvent, makeSeat } from "@/test/fixtures";
import {
	partsText,
	recipientButtonLabel,
	recipientOptions,
	replyHint,
	resolveRecipients,
	resolveReply,
	whisperHint,
	whisperSentence,
} from "./labels";

const player = (id: string, displayName: string, overrides: Partial<Seat> = {}) =>
	makeSeat({ id, role: "player", displayName, ...overrides });

const seats: Seat[] = [
	player("lucas", "Lucas"),
	player("marina", "Marina"),
	makeSeat({ id: "gm", displayName: "Bea" }),
	player("bia", "Bia"),
	player("agata", "Ágata"),
	player("old", "Caio", { status: "inactive" }),
];

describe("recipientOptions (UI-SPEC Para:)", () => {
	it("lists the GM first, then the players by name in pt-BR order, without me", () => {
		const names = (me: string) => recipientOptions(seats, me).map((seat) => seat.displayName);
		expect(names("lucas")).toEqual(["Bea", "Ágata", "Bia", "Marina"]);
		expect(names("gm")).toEqual(["Ágata", "Bia", "Lucas", "Marina"]);
	});

	it("leaves out a seat that is not active", () => {
		expect(recipientOptions(seats, "gm").some((seat) => seat.id === "old")).toBe(false);
	});

	it("is empty for a GM alone at the table", () => {
		expect(recipientOptions([makeSeat()], "gm")).toEqual([]);
	});
});

describe("resolveRecipients (FEED-04)", () => {
	it("reads an empty choice as the whole table", () => {
		expect(resolveRecipients([], seats, "lucas")).toEqual({ kind: "table" });
	});

	it("keeps the order of the choice", () => {
		expect(resolveRecipients(["marina", "bia"], seats, "lucas")).toEqual({
			kind: "whisper",
			to: ["marina", "bia"],
		});
	});

	it("takes out who left and goes on to the others", () => {
		expect(resolveRecipients(["old", "bia"], seats, "lucas")).toEqual({
			kind: "whisper",
			to: ["bia"],
		});
	});

	it("is blocked, never the table, when everybody chosen left", () => {
		expect(resolveRecipients(["old"], seats, "lucas")).toEqual({
			kind: "blocked",
			missing: ["Caio"],
		});
		expect(resolveRecipients(["gone"], seats, "lucas")).toEqual({
			kind: "blocked",
			missing: ["Alguém"],
		});
		// The seat list is not here yet: still not the table.
		expect(resolveRecipients(["bia"], [], null).kind).toBe("blocked");
	});
});

describe("resolveReply (Phase 2.1 D-10)", () => {
	const whisper = (seatId: string, to: string[]) =>
		makeEvent({ seatId, audience: { kind: "whisper", to } });
	const original = whisper("lucas", ["bia", "marina", "old"]);

	it("is who the core rule says, author first, whatever was chosen before", () => {
		expect(resolveReply(original, ["agata"], seats, "marina")).toEqual({
			kind: "whisper",
			to: ["lucas", "bia"],
		});
	});

	it("is blocked, never the table, with everybody gone, and names who it went to", () => {
		const alone = whisper("old", ["marina"]);
		expect(resolveReply(alone, ["old"], seats, "marina")).toEqual({
			kind: "blocked",
			missing: ["Caio"],
		});
		// Even with nobody chosen, and before my seat is known.
		expect(resolveReply(alone, [], seats, "marina").kind).toBe("blocked");
		expect(resolveReply(original, ["lucas"], seats, null).kind).toBe("blocked");
	});
});

describe("recipientButtonLabel (UI-SPEC, name + count)", () => {
	const text = (names: string[]) => {
		const { who, more } = recipientButtonLabel(names);
		return partsText(who) + more;
	};

	it("shows nobody, one, two and more people", () => {
		expect(text([])).toBe("Para: Todos");
		expect(text(["Marina"])).toBe("Para: Marina");
		expect(text(["Marina", "Bia"])).toBe("Para: Marina e Bia");
		expect(text(["Marina", "Bia", "Caio"])).toBe("Para: Marina +2");
		expect(text(["Marina", "Bia", "Caio", "Ana", "Lucas", "Bea"])).toBe("Para: Marina +5");
	});

	it("keeps the names apart from the text, to be isolated on screen (IN-01)", () => {
		expect(recipientButtonLabel(["Marina", "Bia"]).who).toEqual([
			"Para: ",
			{ name: "Marina" },
			" e ",
			{ name: "Bia" },
		]);
	});
});

describe("whisperHint (D-01)", () => {
	it("tells a player that the GM reads it, whoever was chosen", () => {
		const both = "Sussurro: só os selecionados e o mestre veem.";
		expect(whisperHint(["marina"], seats, "lucas")).toBe(both);
		expect(whisperHint(["gm", "marina"], seats, "lucas")).toBe(both);
		expect(whisperHint(["gm"], seats, "lucas")).toBe("Sussurro: só o mestre vê.");
	});

	it("tells the GM that only the chosen see it", () => {
		expect(whisperHint(["marina"], seats, "gm")).toBe("Sussurro: só os selecionados veem.");
	});
});

describe("replyHint (Phase 2.1 UI-SPEC 'Linha do sussurro em resposta')", () => {
	const hint = (to: string[], me: string) => partsText(replyHint(to, seats, me));

	it("one or two people: a player always reads that the GM sees it", () => {
		const both = "Resposta a um sussurro: só quem está nele e o mestre veem.";
		expect(hint(["marina"], "lucas")).toBe(both);
		expect(hint(["marina", "bia"], "lucas")).toBe(both);
		expect(hint(["gm", "marina"], "lucas")).toBe(both);
		expect(hint(["gm"], "lucas")).toBe("Resposta a um sussurro: só o mestre vê.");
		expect(hint(["marina", "bia"], "gm")).toBe("Resposta a um sussurro: só quem está nele vê.");
	});

	it("three or more: every name, and for a player the GM as the last of the list", () => {
		expect(hint(["marina", "bia", "agata"], "lucas")).toBe(
			"Resposta a um sussurro: só Marina, Bia, Ágata e o mestre veem.",
		);
		expect(hint(["gm", "bia", "agata"], "lucas")).toBe(
			"Resposta a um sussurro: só Bia, Ágata e o mestre veem.",
		);
		expect(hint(["marina", "bia", "agata"], "gm")).toBe(
			"Resposta a um sussurro: só Marina, Bia e Ágata veem.",
		);
	});

	it("keeps the names apart from the text, to be isolated on screen (IN-01)", () => {
		const names = replyHint(["marina", "bia", "agata"], seats, "gm").filter(
			(part) => typeof part !== "string",
		);
		expect(names).toEqual([{ name: "Marina" }, { name: "Bia" }, { name: "Ágata" }]);
	});
});

describe("whisperSentence (D-02)", () => {
	const read = (seatId: string, to: string[], mySeatId: string) =>
		partsText(
			whisperSentence({
				event: makeEvent({ seatId, audience: { kind: "whisper", to } }),
				seats,
				mySeatId,
			}),
		);

	it("author: 'Seu sussurro para…' with everybody", () => {
		expect(read("lucas", ["marina"], "lucas")).toBe("Seu sussurro para Marina");
		expect(read("lucas", ["marina", "bia"], "lucas")).toBe("Seu sussurro para Bia e Marina");
	});

	it("recipient: 'para você' first, then the others", () => {
		expect(read("lucas", ["marina"], "marina")).toBe("Sussurro de Lucas para você");
		expect(read("lucas", ["bia", "marina"], "marina")).toBe("Sussurro de Lucas para você e Bia");
		expect(read("lucas", ["agata", "bia", "gm", "marina"], "marina")).toBe(
			"Sussurro de Lucas para você, Bea, Ágata e Bia",
		);
	});

	it("GM who was not chosen: from whom and to whom, without 'você'", () => {
		expect(read("lucas", ["marina"], "gm")).toBe("Sussurro de Lucas para Marina");
		expect(read("lucas", ["gm"], "gm")).toBe("Sussurro de Lucas para você");
	});

	it("still names a person who left, and says 'Alguém' for an unknown seat", () => {
		expect(read("old", ["marina"], "marina")).toBe("Sussurro de Caio para você");
		expect(read("lucas", ["old"], "gm")).toBe("Sussurro de Lucas para Caio");
		expect(read("gone", ["marina"], "marina")).toBe("Sussurro de Alguém para você");
	});
});
