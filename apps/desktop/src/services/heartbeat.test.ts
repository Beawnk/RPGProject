import { MAX_MISSED_PONGS, WS_CONNECT_TIMEOUT_MS } from "@rpg/core";
import { describe, expect, it } from "vitest";
import { heartbeatStep } from "./heartbeat";

describe("heartbeat limits", () => {
	it("tolerates one lost pong and gives a slow handshake 10 s", () => {
		expect(MAX_MISSED_PONGS).toBe(2);
		expect(WS_CONNECT_TIMEOUT_MS).toBe(10000);
	});
});

describe("heartbeatStep", () => {
	it("tolerates one ping without a pong", () => {
		expect(heartbeatStep(0, "timeout")).toEqual({ missed: 1, reconnect: false });
	});

	it("reconnects when MAX_MISSED_PONGS pings in a row go unanswered, starting the count over", () => {
		expect(heartbeatStep(1, "timeout")).toEqual({ missed: 0, reconnect: true });
	});

	it("resets the count on any pong", () => {
		expect(heartbeatStep(1, "pong")).toEqual({ missed: 0, reconnect: false });
		expect(heartbeatStep(0, "pong")).toEqual({ missed: 0, reconnect: false });
	});
});
