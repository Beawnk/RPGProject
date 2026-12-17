import { ERROR_CODES } from "@rpg/core";
import { describe, expect, it } from "vitest";
import indexHtml from "../index.html?raw";
import { errorText, messageForError, networkError, strings } from "./strings";

/** English words that must never reach the person (PLAT-06). */
const ENGLISH = /\b(error|failed|failure|invalid|not found|unauthorized|forbidden|internal)\b/i;

describe("errorText (PLAT-06)", () => {
	it.each(ERROR_CODES)("has a pt-BR text for %s", (code) => {
		const text = errorText[code]();
		expect(text.trim().length).toBeGreaterThan(0);
		expect(text).not.toMatch(ENGLISH);
		expect(text).not.toContain(code);
	});

	it("fills the context into the texts that need it", () => {
		expect(errorText.invite_expired({ date: "15 de dezembro" })).toContain("15 de dezembro");
		expect(errorText.table_full({ tableName: "A Sala Escura" })).toContain("A Sala Escura");
		expect(errorText.invite_not_found({ code: "K7M-3QX" })).toContain("K7M-3QX");
	});

	it("uses the server copy for network failures", () => {
		expect(networkError).toBe(
			"Sem conexão com o servidor. Verifique sua internet e tente de novo.",
		);
		expect(errorText.internal()).toBe(networkError);
	});
});

describe("messageForError", () => {
	it("translates an error that carries a known code", () => {
		expect(messageForError({ code: "rate_limited" })).toBe(errorText.rate_limited());
	});

	it("falls back to the network copy for anything else", () => {
		expect(messageForError({ code: "network" })).toBe(networkError);
		expect(messageForError(new TypeError("Failed to fetch"))).toBe(networkError);
		expect(messageForError(undefined)).toBe(networkError);
	});
});

describe("index.html (PLAT-06)", () => {
	it("declares pt-BR and the app name", () => {
		expect(indexHtml).toContain('lang="pt-BR"');
		expect(indexHtml).toContain(`<title>${strings.app.name}</title>`);
	});
});
