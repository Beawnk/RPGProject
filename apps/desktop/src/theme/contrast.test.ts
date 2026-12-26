import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Criterion 5 of Phase 2.2: every pair of the UI-SPEC "Contraste" tables keeps its minimum. The
 * colors are computed from the formulas of the :root block of src/index.css, the source file (the
 * built CSS splits each formula in two). Only the minimums are asserted, never the decimals of the
 * UI-SPEC table, which were rounded from hexadecimals.
 */
// Built from the file's own path, as in webHeaders.test.ts: Vite rewrites a literal `new URL(...)`.
const css = readFileSync(
	resolve(dirname(fileURLToPath(import.meta.url)), "../index.css"),
	"utf8",
).replace(/\/\*[\s\S]*?\*\//g, "");

const root = /(?:^|\n):root\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
const tokens = new Map(
	[...root.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((match) => [
		match[1]!,
		match[2]!.replace(/\s+/g, " ").trim(),
	]),
);

/** The contract of names (D-03): the UI-SPEC tables, plus four names plan 02.2-02 gave. */
const NAMES = `
	palette-base palette-surface palette-raised palette-tint palette-danger
	foreground muted-foreground primary border feed-narration feed-action feed-speech
	warning warning-foreground presence-online destructive-strong destructive-strong-foreground
	avatar-1 avatar-2 avatar-3 avatar-4 avatar-5 avatar-6 avatar-7
	avatar-1-ink avatar-2-ink avatar-3-ink avatar-4-ink avatar-5-ink avatar-6-ink avatar-7-ink
	background card popover sidebar card-foreground popover-foreground secondary-foreground
	accent-foreground sidebar-foreground secondary muted accent primary-foreground destructive
	input ring sidebar-border warning-surface whisper-border sky sky-dot composer bubble frame
	rail-icon outline-icon
	radius-control radius-card radius-panel radius-dialog radius-bubble frame-width panel-gap
	shadow-panel shadow-dialog shadow-bubble glow-narration glow-primary primary-edge weight-text
	tracking-title
	destructive-edge avatar-edge tracking-display tracking-tab
	deco-star deco-moon deco-moon-dim deco-hill-far deco-hill-near deco-light deco-light-glow
	deco-moon-glow deco-meteor deco-smoke deco-lamp deco-lamp-glass deco-lamp-glow deco-flame
	deco-flame-core
`
	.trim()
	.split(/\s+/)
	.map((name) => `--${name}`);

/** Red, green, blue and alpha from 0 to 1, not premultiplied. */
type Rgba = [number, number, number, number];

function token(name: string): string {
	const value = tokens.get(name);
	if (value === undefined) throw new Error(`missing token ${name}`);
	return value;
}

/** Splits on the commas that are outside parentheses. */
function topLevelArgs(text: string): string[] {
	const args = [""];
	let depth = 0;
	for (const char of text) {
		if (char === "(") depth++;
		if (char === ")") depth--;
		if (char === "," && depth === 0) args.push("");
		else args[args.length - 1] += char;
	}
	return args.map((arg) => arg.trim());
}

/** Reads only what the tokens use; anything else fails instead of being skipped. */
function color(value: string): Rgba {
	const v = value.trim();
	if (v === "transparent") return [0, 0, 0, 0];
	const hex = /^#([0-9a-f]{6})$/i.exec(v);
	if (hex) {
		const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex[1]!.slice(i, i + 2), 16) / 255);
		return [r!, g!, b!, 1];
	}
	const reference = /^var\((--[\w-]+)\)$/.exec(v);
	if (reference) return color(token(reference[1]!));
	if (v.startsWith("color-mix(") && v.endsWith(")")) {
		const [space, first, second] = topLevelArgs(v.slice("color-mix(".length, -1));
		if (space !== "in srgb") throw new Error(`unexpected color space in: ${v}`);
		const [, one, share] = /^(.*?)(?:\s+([\d.]+)%)?$/.exec(first!)!;
		const p = share ? Number(share) / 100 : 0.5;
		const [a, b] = [color(one!), color(second!)];
		const alpha = a[3] * p + b[3] * (1 - p);
		// Premultiplied, as the browser mixes: transparent does not darken the other color.
		const mix = (i: 0 | 1 | 2) => (alpha ? (a[i] * a[3] * p + b[i] * b[3] * (1 - p)) / alpha : 0);
		return [mix(0), mix(1), mix(2), alpha];
	}
	throw new Error(`cannot read the color: ${v}`);
}

const named = (name: string) => color(`var(${name})`);

/** A color laid over an opaque one. */
const over = ([r, g, b, a]: Rgba, back: Rgba): Rgba => [
	r * a + back[0] * (1 - a),
	g * a + back[1] * (1 - a),
	b * a + back[2] * (1 - a),
	1,
];

function luminance(rgba: Rgba): number {
	const [r, g, b] = rgba
		.slice(0, 3)
		.map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
	return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** WCAG 2.x contrast of a text over an opaque surface. */
function ratio(text: Rgba, back: Rgba): number {
	const [a, b] = [luminance(over(text, back)), luminance(back)];
	return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const SKY_WORST = "the worst point of the sky";

/** The strongest color stop of the gradients of --sky, over the night below them. */
function worstSky(): Rgba {
	const stops = topLevelArgs(token("--sky"))
		.filter((layer) => layer.startsWith("radial-gradient("))
		.flatMap((layer) => topLevelArgs(layer.slice("radial-gradient(".length, -1)).slice(1))
		.map((stop) => color(stop.replace(/\s+-?[\d.]+(%|px)$/, "")));
	if (stops.length === 0) throw new Error("--sky has no color stop to check");
	const strongest = stops.reduce((a, b) => (b[3] > a[3] ? b : a));
	return over(strongest, named("--background"));
}

function surface(name: string): Rgba {
	if (name === SKY_WORST) return worstSky();
	const rgba = named(name);
	// A see-through surface would show whatever is behind it, which nothing here measures.
	if (rgba[3] < 1) throw new Error(`${name} must be opaque to be a surface`);
	return rgba;
}

type Pair = [text: string, back: string, minimum: number];

const pairs = (minimum: number, text: string, surfaces: string[]): Pair[] =>
	surfaces.map((back) => [text, back, minimum]);

const TEXT_SURFACES = [
	"--background",
	SKY_WORST,
	"--card",
	"--composer",
	"--accent",
	"--bubble",
	"--deco-hill-far",
	"--deco-hill-near",
	"--deco-moon-dim",
];

const PAIRS: Pair[] = [
	...[
		"--foreground",
		"--muted-foreground",
		"--destructive",
		"--primary",
		"--feed-narration",
		"--feed-action",
		"--feed-speech",
	].flatMap((text) => pairs(4.5, text, TEXT_SURFACES)),
	// The only text allowed over --frame (active tab, rail button) is --foreground.
	["--foreground", "--frame", 4.5],

	["--primary-foreground", "--primary", 4.5],
	["--destructive-strong-foreground", "--destructive-strong", 4.5],
	["--background", "--foreground", 4.5], // the tooltip
	["--warning-foreground", "--warning-surface", 4.5],
	...[1, 2, 3, 4, 5, 6, 7].map((n): Pair => [`--avatar-${n}-ink`, `--avatar-${n}`, 4.5]),

	...pairs(3, "--ring", ["--background", SKY_WORST, "--card", "--composer", "--accent", "--frame"]),
	...pairs(3, "--input", ["--background", "--card", "--composer", "--accent"]),
	...pairs(3, "--whisper-border", [
		"--background",
		SKY_WORST,
		"--card",
		"--composer",
		"--deco-hill-far",
		"--deco-moon-dim",
	]),
	["--muted-foreground", "--frame", 3], // the dot of a closed session
	["--presence-online", "--warning-surface", 3],
];

describe("theme tokens of src/index.css", () => {
	it.each(NAMES)("declares %s in :root", (name) => {
		expect([...tokens.keys()]).toContain(name);
	});

	it.each(PAIRS)("%s over %s keeps at least %s:1", (text, back, minimum) => {
		expect(ratio(named(text), surface(back)), `${text} over ${back}`).toBeGreaterThanOrEqual(
			minimum,
		);
	});

	// The hovered primary button lets 10% of what is behind it through.
	it("--primary-foreground over --primary at 90% on the sky keeps at least 4.5:1", () => {
		const [r, g, b] = named("--primary");
		const hovered = over([r, g, b, 0.9], named("--background"));

		expect(ratio(named("--primary-foreground"), hovered)).toBeGreaterThanOrEqual(4.5);
	});
});
