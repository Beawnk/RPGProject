import { exports } from "cloudflare:workers";

/** Calls the real Worker entry (exports.default.fetch) with a path under the test origin. */
export function call(path: string, init?: RequestInit): Promise<Response> {
	return exports.default.fetch(new Request(`https://rpgmesa.test${path}`, init));
}

export function json(body: unknown, headers: Record<string, string> = {}): RequestInit {
	return {
		method: "POST",
		headers: { "Content-Type": "application/json", ...headers },
		body: JSON.stringify(body),
	};
}

export function authed(token: string, init: RequestInit = {}): RequestInit {
	return {
		...init,
		headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${token}` },
	};
}

export type CreatedDevice = { deviceId: string; displayName: string; token: string };

export async function createDevice(displayName: string): Promise<CreatedDevice> {
	const response = await call("/api/devices", json({ displayName }));
	if (response.status !== 201) throw new Error(`createDevice failed: ${response.status}`);
	return response.json<CreatedDevice>();
}

let counter = 0;
/** A valid clientCmdId (16..64 chars of [A-Za-z0-9_-]) that is unique within the run. */
export function cmdId(): string {
	counter += 1;
	return `cmd_${Date.now().toString(36)}_${counter.toString().padStart(6, "0")}`;
}

export async function createTable(
	token: string,
	name: string,
	clientCmdId = cmdId(),
): Promise<Response> {
	return call("/api/tables", authed(token, json({ name, clientCmdId })));
}
