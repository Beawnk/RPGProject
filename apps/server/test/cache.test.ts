import { describe, expect, it } from "vitest";
import {
	authed,
	call,
	connect,
	createDevice,
	createInvite,
	createRecovery,
	getEvents,
	joinWith,
	seatIdOf,
	tableWith,
	type CreatedDevice,
} from "./helpers";

/** Browsers keep a 410 for good when nothing says otherwise, and may keep any other answer. */
function expectNotStored(response: Response, status: number) {
	expect(response.status).toBe(status);
	expect(response.headers.get("cache-control")).toBe("no-store");
}

describe("no answer of the API is kept by the browser (Phase 2 D-22, T-02-15-02)", () => {
	it("a refused read, and the same address after the device sits at the table again", async () => {
		const { gm, players, tableId } = await tableWith(["Ana"], { chapter: true });
		const ana = players[0] as CreatedDevice;
		const { code: invite } = await createInvite(gm.token, tableId);
		const snapshot = () => call(`/api/tables/${tableId}/snapshot`, authed(ana.token));
		expectNotStored(await snapshot(), 200);

		const { code } = await createRecovery(gm.token, tableId, await seatIdOf(ana.token, tableId));
		expect((await joinWith((await createDevice("Ana")).token, code)).status).toBe(200);
		expectNotStored(await snapshot(), 410);
		expectNotStored(await getEvents(ana.token, tableId, 0), 410);

		expect((await joinWith(ana.token, invite)).status).toBe(200);
		expectNotStored(await snapshot(), 200);
	});

	it("nor an answer without a device or an address that does not exist", async () => {
		const device = await createDevice("Bea");
		expectNotStored(await call("/api/devices/me"), 401);
		expectNotStored(await call("/api/nada", authed(device.token)), 404);
		expectNotStored(await call("/api/health"), 200);
	});

	it("leaves the WebSocket upgrade as it was", async () => {
		const { gm, tableId } = await tableWith([]);
		const client = await connect(gm.token, tableId);
		expect(client.closed).toEqual([]);
		client.ws.close(1000, "done");
	});
});
