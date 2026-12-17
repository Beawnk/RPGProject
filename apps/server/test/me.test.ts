import { describe, expect, it } from "vitest";
import type { MyTables } from "@rpg/core";
import {
	authed,
	call,
	createDevice,
	createGmTable,
	createInvite,
	createTable,
	joinWith,
} from "./helpers";

function myTables(token: string): Promise<Response> {
	return call("/api/me/tables", authed(token));
}

describe("GET /api/me/tables (D-06)", () => {
	it("lists the table the device masters and the one it joined, with the right roles", async () => {
		const { gm: other, tableId: joinedTableId } = await createGmTable("Caio", "Mesa do Caio");
		const { code } = await createInvite(other.token, joinedTableId);

		const bea = await createDevice("Bea");
		const created = await createTable(bea.token, "A Sala Escura");
		expect(created.status).toBe(201);
		const { tableId: ownTableId } = await created.json<{ tableId: string }>();
		expect((await joinWith(bea.token, code)).status).toBe(200);

		const response = await myTables(bea.token);
		expect(response.status).toBe(200);
		const { tables } = await response.json<MyTables>();
		expect(tables).toHaveLength(2);

		const own = tables.find((table) => table.tableId === ownTableId);
		const joined = tables.find((table) => table.tableId === joinedTableId);
		expect(own).toMatchObject({ tableName: "A Sala Escura", role: "gm" });
		expect(joined).toMatchObject({ tableName: "Mesa do Caio", role: "player" });
		expect(typeof own?.joinedAt).toBe("number");
	});

	it("never shows another device's tables (T-08-01)", async () => {
		const { gm } = await createGmTable("Bea", "Só da Bea");
		const stranger = await createDevice("Dani");

		const mine = await (await myTables(gm.token)).json<MyTables>();
		expect(mine.tables).toHaveLength(1);

		const response = await myTables(stranger.token);
		expect(response.status).toBe(200);
		expect(await response.json<MyTables>()).toEqual({ tables: [] });
	});

	it("answers 401 without a device token", async () => {
		const response = await call("/api/me/tables");
		expect(response.status).toBe(401);
		expect(await response.json()).toEqual({ error: "unauthorized" });
	});
});
