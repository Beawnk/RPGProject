import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { installFocusSource } from "./focusSource";

const html = document.documentElement;
const click = () => document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
const press = (key: string, init: KeyboardEventInit = {}) =>
	document.body.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, ...init }));

describe("installFocusSource (G-02.2-8b)", () => {
	let uninstall: () => void;
	beforeEach(() => {
		uninstall = installFocusSource();
	});
	afterEach(() => uninstall());

	it("says nothing before the first click, so the keyboard has its focus ring", () => {
		expect(html).not.toHaveAttribute("data-focus");
	});

	it.each(["Shift", "Control", "Alt", "Meta", "PrintScreen", "a"])(
		"%s after a click does not count as moving with the keyboard",
		(key) => {
			click();
			press(key);
			expect(html).toHaveAttribute("data-focus", "pointer");
		},
	);

	it.each(["Tab", "ArrowRight", "Home", "Escape", "Enter", " "])(
		"%s after a click brings the ring back",
		(key) => {
			click();
			press(key);
			expect(html).not.toHaveAttribute("data-focus");
		},
	);

	it("Shift+Tab goes back with the ring, and a shortcut of the system does not bring it", () => {
		click();
		press("Tab", { altKey: true });
		expect(html).toHaveAttribute("data-focus", "pointer");
		press("Tab", { shiftKey: true });
		expect(html).not.toHaveAttribute("data-focus");
	});

	it("hears a key that a component keeps to itself", () => {
		const menu = document.body.appendChild(document.createElement("div"));
		menu.addEventListener("keydown", (event) => event.stopPropagation());
		click();
		menu.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
		expect(html).not.toHaveAttribute("data-focus");
		menu.remove();
	});
});
