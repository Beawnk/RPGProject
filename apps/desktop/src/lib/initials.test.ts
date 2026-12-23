import { describe, expect, it } from "vitest";
import { initials } from "./initials";

describe("initials (avatar, up to 2 letters)", () => {
	it("uses the first two letters of a single word", () => {
		expect(initials("Ana")).toBe("AN");
	});

	it("uses the first letter of the first two words", () => {
		expect(initials("Ana Clara")).toBe("AC");
		expect(initials("Ana Clara Souza")).toBe("AC");
	});

	it("ignores surrounding and repeated spaces and uppercases", () => {
		expect(initials("  bea  ")).toBe("BE");
		expect(initials("ana   clara")).toBe("AC");
	});

	it("keeps a one-letter name as one letter", () => {
		expect(initials("x")).toBe("X");
	});

	it("never splits an emoji or an accented letter", () => {
		expect(initials("🐉 Dragão")).toBe("🐉D");
		expect(initials("🐉")).toBe("🐉");
		expect(initials("élio")).toBe("ÉL");
	});

	it("shows the number of a repeated name (WR-04)", () => {
		expect(initials("Ana (2)")).toBe("A2");
		expect(initials("Ana Clara (1)")).toBe("A1");
		expect(initials("Ana (irmã)")).toBe("A(");
	});

	it("returns an empty string for a blank name", () => {
		expect(initials("   ")).toBe("");
	});
});
