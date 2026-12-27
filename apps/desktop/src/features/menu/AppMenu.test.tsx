import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import type { ReactNode } from "react";
import { Provider } from "react-redux";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { routes } from "@/routes/router";
import { makeStore } from "@/store/store";
import { strings } from "@/strings";
import { menuLines } from "@/test/menu";
import { AppMenu } from "./AppMenu";

const fetchMock = vi.fn();

beforeEach(() => vi.stubGlobal("fetch", fetchMock));

afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	fetchMock.mockReset();
});

const trigger = () => screen.getByRole("button", { name: "Mais opções" });
const ornamentsItem = () => screen.getByRole("menuitemcheckbox", { name: "Enfeites" });
const ornaments = () => document.querySelectorAll(".ornament");

function renderMenu(children?: ReactNode) {
	const store = makeStore();
	render(
		<Provider store={store}>
			<AppMenu>{children}</AppMenu>
		</Provider>,
	);
	return { store, user: userEvent.setup() };
}

/** The app opened at one address, with its real routes and a store of its own. */
function openAppAt(path: string) {
	const store = makeStore();
	const router = createMemoryRouter(routes, { initialEntries: [path] });
	const view = render(
		<Provider store={store}>
			<RouterProvider router={router} />
		</Provider>,
	);
	return { ...view, store };
}

/** Waits for Boas-vindas: the ⋯ of "Conectando…", which comes before it, leaves with that screen. */
async function openMenuOfWelcome(user: UserEvent) {
	await screen.findByRole("heading", { name: strings.welcome.title });
	await user.click(screen.getByRole("button", { name: "Mais opções" }));
}

describe("AppMenu (Phase 2.2 D-04, D-05)", () => {
	it("has only 'Enfeites', on by default and without a separator, when the screen adds nothing", async () => {
		const { user } = renderMenu();
		expect(trigger()).toHaveAttribute("aria-haspopup", "menu");
		await user.click(trigger());
		expect(menuLines(await screen.findByRole("menu"))).toEqual(["Enfeites"]);
		expect(ornamentsItem()).toHaveAttribute("aria-checked", "true");
	});

	it("leaves no tip behind when a click outside closes the menu", async () => {
		const { user } = renderMenu();
		// jsdom matches :focus-visible on any focus; a browser does not after a click.
		const target = trigger();
		const matches = target.matches.bind(target);
		target.matches = ((selector: string) =>
			selector !== ":focus-visible" && matches(selector)) as typeof target.matches;
		await user.click(target);
		await screen.findByRole("menu");
		await user.pointer({ keys: "[MouseLeft]", target: document.documentElement });
		await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
		expect(target).toHaveFocus();
		// The tip opens on a timer of 0 ms and is drawn a moment later.
		await act(() => new Promise((done) => setTimeout(done, 50)));
		expect(screen.queryByRole("tooltip")).toBeNull();
	});

	it("puts 'Enfeites' after the items of the screen", async () => {
		const { user } = renderMenu(<DropdownMenuItem>{strings.invite.open}</DropdownMenuItem>);
		await user.click(trigger());
		expect(menuLines(await screen.findByRole("menu"))).toEqual(["Convidar", "—", "Enfeites"]);
	});

	it("draws the switch at the end of the line, as decoration", async () => {
		const { user } = renderMenu();
		await user.click(trigger());
		await screen.findByRole("menu");
		const drawing = ornamentsItem().lastElementChild;
		expect(drawing).toHaveAttribute("data-slot", "menu-switch");
		expect(drawing).toHaveAttribute("aria-hidden", "true");
		// The drawing follows this attribute of the line.
		expect(ornamentsItem()).toHaveAttribute("data-state", "checked");
		await user.click(ornamentsItem());
		expect(ornamentsItem()).toHaveAttribute("data-state", "unchecked");
	});

	it("a click changes it at once, and the menu stays open to change it back", async () => {
		const { store, user } = renderMenu();
		await user.click(trigger());
		await screen.findByRole("menu");
		await user.click(ornamentsItem());
		expect(ornamentsItem()).toHaveAttribute("aria-checked", "false");
		expect(store.getState().preferences.ornaments).toBe(false);
		await user.click(ornamentsItem());
		expect(ornamentsItem()).toHaveAttribute("aria-checked", "true");
		expect(store.getState().preferences.ornaments).toBe(true);
		expect(screen.queryByRole("dialog")).toBeNull();
		expect(screen.queryByRole("alertdialog")).toBeNull();
	});

	it("works with the keyboard: Enter opens, Enter and Space change, Esc goes back to the ⋯", async () => {
		const { user } = renderMenu();
		await user.tab();
		expect(trigger()).toHaveFocus();
		await user.keyboard("{Enter}");
		await screen.findByRole("menu");
		expect(ornamentsItem()).toHaveFocus();
		await user.keyboard("{Enter}");
		expect(ornamentsItem()).toHaveAttribute("aria-checked", "false");
		await user.keyboard(" ");
		expect(ornamentsItem()).toHaveAttribute("aria-checked", "true");
		await user.keyboard("{Escape}");
		expect(screen.queryByRole("menu")).toBeNull();
		expect(trigger()).toHaveFocus();
	});
});

describe("the choice of the ornaments (Phase 2.2 D-06)", () => {
	it("is kept: off on one screen, off in the first drawing of another one, and never sent", async () => {
		const user = userEvent.setup();
		const first = openAppAt("/");
		expect(ornaments()).not.toHaveLength(0);
		await openMenuOfWelcome(user);
		await user.click(ornamentsItem());
		expect(ornaments()).toHaveLength(0);
		first.unmount();

		// The app loaded again, on another screen: nothing is awaited before looking at the page.
		const second = openAppAt("/entrar");
		expect(ornaments()).toHaveLength(0);
		expect(second.store.getState().preferences.ornaments).toBe(false);
		expect(await screen.findByLabelText(strings.join.codeLabel)).toBeInTheDocument();
		await user.click(trigger());
		expect(ornamentsItem()).toHaveAttribute("aria-checked", "false");
		expect(ornaments()).toHaveLength(0);

		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("a device that keeps nothing still changes the screen, and says nothing", async () => {
		vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
			throw new DOMException("full", "QuotaExceededError");
		});
		const user = userEvent.setup();
		openAppAt("/");
		await openMenuOfWelcome(user);
		await user.click(ornamentsItem());
		expect(ornamentsItem()).toHaveAttribute("aria-checked", "false");
		expect(ornaments()).toHaveLength(0);
		expect(screen.queryByRole("alert")).toBeNull();
		expect(screen.queryByRole("status")).toBeNull();
	});
});
