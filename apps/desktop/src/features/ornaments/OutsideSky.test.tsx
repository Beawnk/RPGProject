import { render } from "@testing-library/react";
import { Provider } from "react-redux";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";
import { OutsideLayout } from "@/routes/OutsideLayout";
import { makeStore } from "@/store/store";

/** The layout of the screens outside the table, with an empty screen in it. */
function renderLayout() {
	const router = createMemoryRouter([
		{ Component: OutsideLayout, children: [{ path: "/", element: <main /> }] },
	]);
	return render(
		<Provider store={makeStore()}>
			<RouterProvider router={router} />
		</Provider>,
	);
}

const sky = () => document.querySelector(".outside-sky");
const all = (selector: string) => sky()?.querySelectorAll(selector) ?? [];

describe("OutsideSky (Phase 2.2 D-09)", () => {
	it("is decoration: hidden from screen readers, without text and without anything to focus", () => {
		renderLayout();
		expect(sky()).toHaveAttribute("aria-hidden", "true");
		expect(sky()).toHaveClass("ornament", "pointer-events-none");
		expect(sky()?.textContent).toBe("");
		expect(all("a, button, input, [tabindex]")).toHaveLength(0);
	});

	it("draws the moon, the stars, the shooting star and the hills, and no lantern", () => {
		renderLayout();
		expect(all(".moon")).toHaveLength(1);
		expect(all(".stars-wide .star")).toHaveLength(14);
		expect(all(".meteor")).toHaveLength(1);
		expect(all(".hills")).toHaveLength(1);
		expect(all(".lantern")).toHaveLength(0);
	});

	it("draws the house with three windows, each one twice, and three puffs of smoke", () => {
		renderLayout();
		// A still copy carries the glow and the one on top dims, so no filter is animated.
		expect(all(".window-glow rect")).toHaveLength(3);
		expect(all(".window-light rect")).toHaveLength(3);
		expect(all("svg.puff")).toHaveLength(3);
	});

	it("does not exist with the ornaments off", () => {
		localStorage.setItem("rpg.ornaments", "off");
		renderLayout();
		expect(sky()).not.toBeInTheDocument();
		expect(document.querySelector(".ornament, .moon, .star, .meteor, .hills, .puff")).toBeNull();
	});
});
