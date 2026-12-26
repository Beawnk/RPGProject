import { render, screen } from "@testing-library/react";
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

	it("every ornament is decoration: hidden, behind and out of the pointer's way", async () => {
		drawTable();
		await settled.full();
		expect(ornaments()).toHaveLength(3);
		for (const ornament of ornaments()) {
			expect(ornament).toHaveAttribute("aria-hidden", "true");
			expect(ornament).toHaveClass("absolute", "-z-10", "pointer-events-none");
			expect(ornament.textContent).toBe("");
			expect(ornament.querySelectorAll("a, button, input, textarea, [tabindex]")).toHaveLength(0);
		}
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
