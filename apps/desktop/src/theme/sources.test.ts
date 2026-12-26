import { readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Guards over the source files (D-03 and UI-SPEC "A aparência não pode depender do tema do
 * Windows"): a theme changes variables only, so no component may carry a color of its own, and
 * there is one appearance whatever the theme of the system is.
 */
// Built from the file's own path, as in webHeaders.test.ts: Vite rewrites a literal `new URL(...)`.
const src = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** Paths relative to src, with "/" on every system. */
const files = readdirSync(src, { recursive: true, encoding: "utf8" })
	.map((file) => file.replaceAll("\\", "/"))
	.sort();

/** "file:line: text" of every line that matches. */
function linesWith(pattern: RegExp, names: string[]): string[] {
	return names.flatMap((name) =>
		readFileSync(resolve(src, name), "utf8")
			.split(/\r?\n/)
			.flatMap((line, i) => (pattern.test(line) ? [`${name}:${i + 1}: ${line.trim()}`] : [])),
	);
}

// The project defines no `dark` variant, so these classes follow the theme of the system.
const SYSTEM_DARK_CLASS = /\bdark:/;
// A hexadecimal color, rgb()/rgba(), or a variable of the palette layer.
const OWN_COLOR = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b|\brgba?\(|--palette-/i;

describe("component sources", () => {
	const ui = files.filter((file) => file.startsWith("components/ui/"));
	const tsx = files.filter((file) => file.endsWith(".tsx") && !file.endsWith(".test.tsx"));

	it("finds the files it has to check", () => {
		expect(ui).toContain("components/ui/button.tsx");
		expect(tsx).toContain("routes/TableScreen.tsx");
	});

	it("components/ui has no class of the system's dark theme", () => {
		expect(linesWith(SYSTEM_DARK_CLASS, ui)).toEqual([]);
	});

	it("no component carries a color of its own", () => {
		expect(linesWith(OWN_COLOR, tsx)).toEqual([]);
	});
});
