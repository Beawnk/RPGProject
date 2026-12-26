import { cleanup, getRoles, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TableScreen } from "@/routes/TableScreen";
import { makeStore } from "@/store/store";
import { strings } from "@/strings";
import {
	makeChapter,
	makeChapterList,
	makeEvent,
	makeSeatList,
	makeSnapshot,
} from "@/test/fixtures";
import { stubNarrowWindow } from "@/test/window";

// The live connection has its own tests; the drawings only need the screen.
vi.mock("@/services/socket", () => ({ connectTable: () => () => {}, reconnectNow: () => {} }));

const TABLE_ID = "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e";
const NARRATION = "A porta range e uma luz fraca aparece no corredor.";
const table = { id: TABLE_ID, name: "A Sala Escura", createdAt: 1 };

const full = makeSnapshot({
	table,
	mySeatId: "gm",
	seats: makeSeatList(),
	events: [
		makeEvent({ seq: 1, type: "chapter.opened", createdAt: 2 }),
		makeEvent({ seq: 2, type: "narration", body: NARRATION, createdAt: 2 }),
	],
	chapters: makeChapterList([makeChapter({ openedAt: 2 })]),
});

/** A table nobody played yet: no session, only the line of its creation. */
const empty = makeSnapshot({
	table,
	mySeatId: "gm",
	seats: makeSeatList(),
	events: [makeEvent({ seq: 1, type: "table.created", chapterNumber: null })],
	chapters: makeChapterList([], 0),
});

type Feed = "full" | "empty" | "loading" | "offline" | "notFound";

/** What shows that the screen reached each state. */
const settled: Record<Feed, () => Promise<unknown>> = {
	full: () => screen.findByText(NARRATION),
	empty: () => screen.findByRole("button", { name: "Abrir Sessão 1" }),
	loading: () => screen.findByTestId("feed-skeleton"),
	offline: () => screen.findByRole("heading", { name: strings.table.openErrorTitle }),
	notFound: () => screen.findByRole("heading", { name: strings.table.notFoundTitle }),
};

function drawTable(feed: Feed = "full") {
	vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
		if (feed === "loading") return new Promise<Response>(() => {});
		if (feed === "offline") throw new TypeError("Failed to fetch");
		if (feed === "notFound") return Response.json({ error: "not_member" }, { status: 404 });
		return Response.json(feed === "empty" ? empty : full);
	});
	const router = createMemoryRouter([{ path: "/mesa/:tableId", element: <TableScreen /> }], {
		initialEntries: [`/mesa/${TABLE_ID}`],
	});
	render(
		<Provider store={makeStore()}>
			<RouterProvider router={router} />
		</Provider>,
	);
}

const ornaments = () => [...document.querySelectorAll(".ornament")];
const one = (selector: string) => document.querySelector(selector);
const count = (selector: string) => document.querySelectorAll(selector).length;

afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

/** What a wide window draws whatever the feed is doing: the header, the feed's foot. */
function expectWideSky() {
	expect(one("header > .header-sky")).not.toBeNull();
	expect(count(".header-sky .star")).toBe(7);
	expect(count(".header-sky .moon")).toBe(1);
	expect(count(".header-sky .meteor")).toBe(1);
	expect(one("main")?.firstElementChild).toHaveClass("feed-sky");
	expect(count(".feed-sky .star")).toBe(8);
	expect(count(".feed-sky .hills")).toBe(1);
	expect(one(".dim-moon")).toBeNull();
}

describe("TableOrnaments on a wide window (Phase 2.2 D-08)", () => {
	it.each(["full", "empty", "loading", "offline"] as const)(
		"draws the sky of the header, the hills, 8 stars and the lantern with the feed %s",
		async (feed) => {
			drawTable(feed);
			await settled[feed]();
			expectWideSky();
			expect(count(".rail-lantern .lantern-body")).toBe(1);
			expect(count(".rail-lantern .flame")).toBe(2);
		},
	);

	it("the lantern follows the rail: a table that is not there has neither", async () => {
		drawTable("notFound");
		await settled.notFound();
		expectWideSky();
		expect(screen.queryByRole("button", { name: /^Sessões/ })).toBeNull();
		expect(one(".rail-lantern")).toBeNull();
	});

	it.each(["full", "empty", "loading", "offline"] as const)(
		"off: nothing of it in the page from the first drawing on, with the feed %s",
		async (feed) => {
			localStorage.setItem("rpg.ornaments", "off");
			drawTable(feed);
			expect(ornaments()).toHaveLength(0);
			await settled[feed]();
			expect(ornaments()).toHaveLength(0);
			expect(one(".star, .moon, .meteor, .hills, .puff, .lantern-body, .flame")).toBeNull();
		},
	);

	it.each(["on", "off"])(
		"keeps the still dots of the feed with the ornaments %s: they are part of the theme",
		async (choice) => {
			localStorage.setItem("rpg.ornaments", choice);
			drawTable();
			await settled.full();
			const dots = one("main > .feed-dots");
			expect(dots).toHaveAttribute("aria-hidden", "true");
			expect(dots).toHaveClass("absolute", "-z-20", "pointer-events-none");
			expect(dots).not.toHaveClass("ornament");
		},
	);
});

describe("TableOrnaments below 1192px (Phase 2.2 D-10)", () => {
	it.each(["full", "empty", "loading", "offline"] as const)(
		"draws six margin stars, the dim moon and the lantern, without header sky or hills (%s)",
		async (feed) => {
			stubNarrowWindow();
			drawTable(feed);
			await settled[feed]();
			expect(one(".header-sky")).toBeNull();
			expect(one("main")?.firstElementChild).toHaveClass("feed-sky");
			expect(count(".feed-sky .star")).toBe(6);
			expect(count(".feed-sky .dim-moon")).toBe(1);
			expect(one(".hills, .puff, .window-light, .meteor, .moon")).toBeNull();
			expect(count(".rail-lantern .lantern-body")).toBe(1);
		},
	);

	it("keeps the six stars in the margins and the moon with its four small ones", async () => {
		stubNarrowWindow();
		drawTable();
		await settled.full();
		const places = [...document.querySelectorAll(".feed-sky .stars > svg")].map(
			(star) => `${star.getAttribute("x")} ${star.getAttribute("y")}`,
		);
		expect(places).toEqual(["8 9%", "8 52%", "8 80%", "100% 24%", "100% 38%", "100% 66%"]);
		// The small stars of the moon are part of it: its dim color, and no twinkling.
		expect(count(".dim-moon path")).toBe(5);
		expect(count(".dim-moon .star")).toBe(0);
	});

	it("off: nothing of it in the page from the first drawing on", async () => {
		stubNarrowWindow();
		localStorage.setItem("rpg.ornaments", "off");
		drawTable();
		expect(ornaments()).toHaveLength(0);
		await settled.full();
		expect(ornaments()).toHaveLength(0);
		expect(one(".star, .dim-moon, .lantern-body, .flame")).toBeNull();
	});
});

/**
 * Every element of the accessible tree, with its role and its accessible name. The name matcher of
 * queryAllByRole also runs for hidden elements, so only the names of what it returns are kept.
 */
function accessibleTree(): string[] {
	return Object.keys(getRoles(document.body)).flatMap((role) => {
		const names = new Map<Element, string>();
		return screen
			.queryAllByRole(role, { name: (name, element) => names.set(element!, name).size > 0 })
			.map((element) => `${role}: ${names.get(element)}`);
	});
}

const versions = [
	["wide", () => {}, 3],
	["narrow", stubNarrowWindow, 2],
] as const;

describe("An ornament does not get in the way (UI-SPEC backstop)", () => {
	it.each(versions)(
		"%s window: the accessible tree is the same with the ornaments on and off",
		async (_, prepare, layers) => {
			prepare();
			const drawn = async (choice: "on" | "off") => {
				localStorage.setItem("rpg.ornaments", choice);
				drawTable();
				await settled.full();
				expect(ornaments()).toHaveLength(choice === "on" ? layers : 0);
				const tree = accessibleTree();
				cleanup();
				return tree;
			};
			const on = await drawn("on");
			const off = await drawn("off");
			expect(on).toContain("heading: A Sala Escura");
			expect(on.length).toBeGreaterThan(20);
			expect(off).toEqual(on);
		},
	);

	it.each(versions)("%s window: Tab never enters an ornament", async (_, prepare) => {
		prepare();
		drawTable();
		await settled.full();
		const user = userEvent.setup();
		const visited = new Set<Element>();
		for (let presses = 0; presses < 100; presses++) {
			await user.tab();
			const focused = document.activeElement!;
			if (visited.has(focused)) break;
			visited.add(focused);
			expect(focused.closest(".ornament")).toBeNull();
		}
		expect(visited.size).toBeGreaterThan(5);
	});

	// jsdom has no layout, so a click cannot be aimed: what lets it through is checked instead.
	it.each(versions)(
		"%s window: every ornament is hidden, behind and out of the pointer's way",
		async (_, prepare, layers) => {
			prepare();
			drawTable();
			await settled.full();
			expect(ornaments()).toHaveLength(layers);
			for (const ornament of ornaments()) {
				expect(ornament).toHaveAttribute("aria-hidden", "true");
				expect(ornament).toHaveClass("absolute", "-z-10", "pointer-events-none");
				expect(ornament.querySelectorAll(".pointer-events-auto")).toHaveLength(0);
				expect(ornament.textContent).toBe("");
				expect(ornament.querySelectorAll("a, button, input, textarea, [tabindex]")).toHaveLength(0);
			}
		},
	);
});
