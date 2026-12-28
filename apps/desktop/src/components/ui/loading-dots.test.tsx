import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LoadingDots } from "./loading-dots";

const css = readFileSync(
	resolve(dirname(fileURLToPath(import.meta.url)), "../../index.css"),
	"utf8",
).replace(/\/\*[\s\S]*?\*\//g, "");

/** The whole block, braces included, that opens with `prelude`. */
function block(prelude: string): string {
	const start = css.indexOf(prelude);
	expect(start, prelude).toBeGreaterThanOrEqual(0);
	let depth = 0;
	for (let at = css.indexOf("{", start); at < css.length; at++) {
		if (css[at] === "{") depth++;
		if (css[at] === "}" && --depth === 0) return css.slice(start, at + 1);
	}
	throw new Error(`no end for ${prelude}`);
}

const centers = (dots: Element) =>
	[...dots.querySelectorAll("circle")].map((circle) => Number(circle.getAttribute("cx")));

const draw = (wide?: boolean) =>
	render(<LoadingDots wide={wide} />).container.querySelector('[data-slot="loading-dots"]')!;

describe("LoadingDots (Phase 2.1 UI-SPEC, três pontinhos)", () => {
	it("beside a text: 16 × 16 with the dots at 2.5, 8 and 13.5", () => {
		const dots = draw();
		expect(dots).toHaveAttribute("viewBox", "0 0 16 16");
		expect(dots).toHaveClass("size-4");
		expect(dots).not.toHaveClass("w-6");
		expect(centers(dots)).toEqual([2.5, 8, 13.5]);
	});

	it("alone in a button: 24 × 16 with the dots at 5, 12 and 19", () => {
		const dots = draw(true);
		expect(dots).toHaveAttribute("viewBox", "0 0 24 16");
		expect(dots).toHaveClass("size-4", "w-6");
		expect(centers(dots)).toEqual([5, 12, 19]);
	});

	it("is a drawing of 3px dots that says nothing to a screen reader", () => {
		const dots = draw();
		expect(dots).toHaveAttribute("aria-hidden", "true");
		expect(dots).toHaveAttribute("fill", "currentColor");
		for (const circle of dots.querySelectorAll("circle")) {
			expect(circle).toHaveAttribute("r", "1.5");
			expect(circle).toHaveAttribute("cy", "8");
		}
	});

	it("moves only when the system does not ask for less movement, one dot after the other", () => {
		const motion = block("@media (prefers-reduced-motion: no-preference)");
		expect(motion).toMatch(/animation:\s*loading-dot 1\.2s ease-in-out infinite backwards/);
		expect(motion).toContain("animation-delay: 0.16s");
		expect(motion).toContain("animation-delay: 0.32s");
		// Nothing about the dots is declared outside that query.
		expect(css.replace(motion, "")).not.toContain("loading-dot");
	});

	it("moves them with transform and nothing else", () => {
		const frames = block("@keyframes loading-dot");
		const properties = [...frames.matchAll(/([a-z-]+)\s*:/g)].map((match) => match[1]);
		expect(new Set(properties)).toEqual(new Set(["transform"]));
		expect(frames).toContain("translateY(2px)");
		expect(frames).toContain("translateY(-2px)");
	});
});
