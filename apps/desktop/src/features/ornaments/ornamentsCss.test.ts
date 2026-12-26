import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * The rules of motion of the ornaments, checked on the source file: jsdom runs no animation, and
 * what they prevent (frames drawn without stopping, three solid dots on the chimney under "reduzir
 * movimento") does not show in a component test.
 */
const css = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "ornaments.css"), "utf8");

const MOTION = "@media (prefers-reduced-motion: no-preference)";

type Rule = { selectors: string[]; context: string[]; declarations: [string, string][] };

/** Every block of the file with its own declarations and the blocks around it. */
function parse(source: string): Rule[] {
	const rules: Rule[] = [];
	const open: { prelude: string; declarations: [string, string][] }[] = [];
	let text = "";
	for (const char of source.replace(/\/\*[\s\S]*?\*\//g, "")) {
		if (char === "{") {
			open.push({ prelude: text.trim().replace(/\s+/g, " "), declarations: [] });
			text = "";
		} else if (char === ";" || char === "}") {
			const colon = text.indexOf(":");
			if (colon > 0) {
				const declaration: [string, string] = [
					text.slice(0, colon).trim(),
					text.slice(colon + 1).trim(),
				];
				open.at(-1)?.declarations.push(declaration);
			}
			text = "";
			if (char === ";") continue;
			const block = open.pop();
			if (!block) continue;
			rules.push({
				selectors: block.prelude.split(",").map((selector) => selector.trim()),
				context: open.map((outer) => outer.prelude),
				declarations: block.declarations,
			});
		} else {
			text += char;
		}
	}
	return rules;
}

const rules = parse(css);
const inKeyframes = (rule: Rule) => rule.context.some((outer) => outer.startsWith("@keyframes"));
const styleRules = rules.filter(
	(rule) => !inKeyframes(rule) && !rule.selectors[0]?.startsWith("@"),
);

/** `animation` and its longhands; the play state is the pause, which is not a movement. */
const isAnimation = ([property]: [string, string]) =>
	/^animation(-|$)/.test(property) && property !== "animation-play-state";

/** The class of the element a selector styles: the last one of its last compound. */
const subject = (selector: string) =>
	selector
		.split(/[\s>+~]+/)
		.at(-1)
		?.match(/\.[\w-]+/g)
		?.at(-1);

const subjectsWith = (matches: (declaration: [string, string]) => boolean) =>
	new Set(
		styleRules
			.filter((rule) => rule.declarations.some(matches))
			.flatMap((rule) => rule.selectors.map(subject)),
	);

const seconds = (value: string) =>
	[...value.matchAll(/(?<![\w.])(-?\d*\.?\d+)m?s\b/g)].map((match) => Number(match[1]));

describe("ornaments.css: the rules of motion (Phase 2.2 UI-SPEC, Movimento)", () => {
	it("animates the stars, the windows, the smoke, the shooting star and the flame", () => {
		const animated = subjectsWith(isAnimation);
		for (const name of [".star", ".window-light", ".puff", ".meteor", ".flame"]) {
			expect(animated, name).toContain(name);
		}
	});

	it("declares every animation only when the system does not ask for less movement", () => {
		const outside = styleRules
			.filter((rule) => rule.declarations.some(isAnimation) && !rule.context.includes(MOTION))
			.map((rule) => rule.selectors.join(", "));
		expect(outside).toEqual([]);
	});

	it.each([
		["the smoke", ".puff"],
		["the shooting star", ".meteor"],
	])("keeps %s invisible in its base style", (_, name) => {
		const base = styleRules.filter(
			(rule) => rule.context.length === 0 && rule.selectors.some((s) => subject(s) === name),
		);
		expect(base.flatMap((rule) => rule.declarations)).toContainEqual(["opacity", "0"]);
	});

	it("moves only opacity and transform in the keyframes", () => {
		const frames = rules.filter(inKeyframes);
		expect(frames.length).toBeGreaterThan(0);
		const properties = frames.flatMap((rule) => rule.declarations.map(([property]) => property));
		expect([...new Set(properties)].sort()).toEqual(["opacity", "transform"]);
	});

	it("never animates something that has a filter", () => {
		const animated = subjectsWith(isAnimation);
		const filtered = subjectsWith(([property]) => property === "filter");
		expect([...filtered].filter((name) => animated.has(name))).toEqual([]);
	});

	it("uses no fill mode and no positive delay", () => {
		for (const [property, value] of styleRules.flatMap((rule) => rule.declarations)) {
			expect(property).not.toBe("animation-fill-mode");
			if (property === "animation") {
				expect(value).not.toMatch(/\b(forwards|backwards|both)\b/);
				// The second time of the shorthand is the delay.
				expect(seconds(value)[1] ?? 0, value).toBeLessThanOrEqual(0);
			}
			if (property === "animation-delay") {
				for (const delay of seconds(value)) expect(delay, value).toBeLessThanOrEqual(0);
			}
		}
	});

	it("keeps the light of the windows visible as it dims: the still copy under it is dark", () => {
		const still = styleRules.filter((rule) =>
			rule.selectors.some((s) => subject(s) === ".window-glow"),
		);
		expect(still.flatMap((rule) => rule.declarations)).toContainEqual([
			"fill",
			"var(--deco-hill-near)",
		]);
	});

	it("keeps the dim moon of a narrow table still and without glow (D-10)", () => {
		const dim = styleRules
			.filter((rule) => rule.selectors.some((s) => subject(s) === ".dim-moon"))
			.flatMap((rule) => rule.declarations);
		expect(dim).toContainEqual(["fill", "var(--deco-moon-dim)"]);
		expect(dim.map(([property]) => property)).not.toContain("filter");
		expect(subjectsWith(isAnimation)).not.toContain(".dim-moon");
	});

	it("stops every ornament with one rule, which no animation shorthand can undo", () => {
		const pause = styleRules.find((rule) =>
			rule.selectors.includes('html[data-motion="paused"] .ornament'),
		);
		expect(pause?.selectors).toContain('html[data-motion="paused"] .ornament *');
		expect(pause?.declarations).toEqual([["animation-play-state", "paused !important"]]);
	});
});
