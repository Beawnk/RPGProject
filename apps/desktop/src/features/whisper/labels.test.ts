import type { Seat } from "@rpg/core";
import { describe, expect, it } from "vitest";
import { makeEvent, makeSeat } from "@/test/fixtures";
import {
	partsText,
	recipientButtonLabel,
	recipientOptions,
	replyRecipients,
	resolveRecipients,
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

describe("replyRecipients (UI-SPEC Responder em sussurro)", () => {
	const reply = (seatId: string, to: string[], mySeatId: string | null) =>
		replyRecipients(makeEvent({ seatId, audience: { kind: "whisper", to } }), seats, mySeatId);

	it("is the author first, then the other recipients, without me", () => {
		expect(reply("lucas", ["marina"], "marina")).toEqual(["lucas"]);
		expect(reply("lucas", ["bia", "gm", "marina"], "marina")).toEqual(["lucas", "bia", "gm"]);
	});

	it("GM who was not chosen: author and recipients", () => {
		expect(reply("lucas", ["marina"], "gm")).toEqual(["lucas", "marina"]);
	});

	it("leaves out who is not at the table any more", () => {
		expect(reply("old", ["bia", "marina"], "marina")).toEqual(["bia"]);
		expect(reply("old", ["marina"], "marina")).toEqual([]);
	});

	it("is empty for my own whisper, for a public message and before my seat is known", () => {
		expect(reply("lucas", ["marina"], "lucas")).toEqual([]);
		expect(replyRecipients(makeEvent({ seatId: "gm" }), seats, "marina")).toEqual([]);
		expect(reply("lucas", ["marina"], null)).toEqual([]);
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
