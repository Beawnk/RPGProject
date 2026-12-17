import type { MyTable } from "@rpg/core";
import { describe, expect, it } from "vitest";
import { orderMyTables } from "./orderTables";

const table = (tableId: string, joinedAt: number): MyTable => ({
	tableId,
	tableName: tableId,
	role: "player",
	joinedAt,
});

const ids = (tables: MyTable[]) => tables.map((t) => t.tableId);

describe("orderMyTables (S4 order)", () => {
	it("puts the most recently opened table first", () => {
		const tables = [table("a", 1), table("b", 2), table("c", 3)];
		expect(ids(orderMyTables(tables, { a: 100, b: 300, c: 200 }))).toEqual(["b", "c", "a"]);
	});

	it("lists opened tables before never-opened ones, then by most recent join", () => {
		const tables = [table("old", 1), table("new", 5), table("opened", 2), table("mid", 3)];
		expect(ids(orderMyTables(tables, { opened: 10 }))).toEqual(["opened", "new", "mid", "old"]);
	});

	it("orders by join date when nothing was opened, without touching the input", () => {
		const tables = [table("a", 1), table("b", 2)];
		expect(ids(orderMyTables(tables, {}))).toEqual(["b", "a"]);
		expect(ids(tables)).toEqual(["a", "b"]);
	});
});
