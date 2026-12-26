import { act, render, screen } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { Provider } from "react-redux";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeStore } from "@/store/store";
import { strings } from "@/strings";
import { routes } from "./router";

const fetchMock = vi.fn();

beforeEach(() => vi.stubGlobal("fetch", fetchMock));

afterEach(() => {
	vi.unstubAllGlobals();
	fetchMock.mockReset();
});

/** The app as it opens: the real routes, a new store and a device without a name. */
function openApp() {
	const router = createMemoryRouter(routes, { initialEntries: ["/"] });
	const view = render(
		<Provider store={makeStore()}>
			<RouterProvider router={router} />
		</Provider>,
	);
	return { ...view, router };
}

const sky = () => document.querySelector(".outside-sky");
const dots = () => document.querySelector(".sky-dots");
const ornamentsItem = () => screen.getByRole("menuitemcheckbox", { name: "Enfeites" });

/** Waits for Boas-vindas: the ⋯ of "Conectando…", which comes before it, leaves with that screen. */
async function openMenuOfWelcome(user: UserEvent) {
	await screen.findByRole("heading", { name: strings.welcome.title });
	await user.click(screen.getByRole("button", { name: "Mais opções" }));
}

describe("OutsideLayout (Phase 2.2: D-04 to D-07)", () => {
	it("turns the ornaments off in the ⋯ and keeps them off the next time the app opens", async () => {
		const user = userEvent.setup();
		const first = openApp();
		expect(sky()).toBeInTheDocument();

		await openMenuOfWelcome(user);
		expect(ornamentsItem()).toHaveAttribute("aria-checked", "true");

		await user.click(ornamentsItem());
		expect(ornamentsItem()).toHaveAttribute("aria-checked", "false");
		expect(screen.getByRole("menu")).toBeInTheDocument();
		expect(sky()).not.toBeInTheDocument();
		expect(localStorage.getItem("rpg.ornaments")).toBe("off");
		first.unmount();

		// The first drawing already has none: nothing is asserted after an await.
		openApp();
		expect(sky()).not.toBeInTheDocument();

		await openMenuOfWelcome(user);
		expect(sky()).not.toBeInTheDocument();
		await user.click(ornamentsItem());
		expect(ornamentsItem()).toHaveAttribute("aria-checked", "true");
		expect(sky()).toBeInTheDocument();
		// D-06: the choice never leaves the device.
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("keeps the same sky from Boas-vindas to Entrar, so its animations do not restart", async () => {
		const { router } = openApp();
		await screen.findByRole("heading", { name: strings.welcome.title });
		const before = sky();
		expect(before).toBeInTheDocument();

		await act(() => router.navigate("/entrar"));

		expect(await screen.findByLabelText(strings.join.codeLabel)).toBeInTheDocument();
		expect(sky()).toBe(before);
	});

	// D-07: the still dots are part of the theme, so the switch does not take them.
	it("keeps the still star dots with the ornaments on and off, outside their layer", async () => {
		const user = userEvent.setup();
		openApp();
		const before = dots();
		expect(before).toHaveAttribute("aria-hidden", "true");
		expect(before).toHaveClass("pointer-events-none");
		expect(sky()).not.toContainElement(before as HTMLElement);

		await openMenuOfWelcome(user);
		await user.click(ornamentsItem());

		expect(sky()).not.toBeInTheDocument();
		expect(dots()).toBeInTheDocument();
		expect(dots()).not.toHaveClass("ornament");
	});

	it("draws the sky as decoration: hidden from screen readers and out of the Tab order", () => {
		openApp();
		expect(sky()).toHaveClass("ornament", "pointer-events-none");
		expect(sky()).toHaveAttribute("aria-hidden", "true");
		expect(sky()?.querySelector("a, button, [tabindex]")).toBeNull();
	});
});
