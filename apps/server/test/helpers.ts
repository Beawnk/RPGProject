import { exports } from "cloudflare:workers";
import { expect } from "vitest";
import type { ServerMessage, Snapshot, TableEvent } from "@rpg/core";

let ipCounter = 0;
/** A distinct client IP per call, so normal tests never share a rate-limit bucket. */
export function nextIp(): string {
	ipCounter += 1;
	return `10.${(ipCounter >> 16) & 255}.${(ipCounter >> 8) & 255}.${ipCounter & 255}`;
}

/**
 * Calls the real Worker entry (exports.default.fetch) with a path under the test origin.
 * Sends a fresh `cf-connecting-ip` unless the request sets one (the rate-limit test does).
 */
export function call(path: string, init?: RequestInit): Promise<Response> {
	const request = new Request(`https://rpgmesa.test${path}`, init);
	if (!request.headers.has("cf-connecting-ip")) request.headers.set("cf-connecting-ip", nextIp());
	return exports.default.fetch(request);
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

/** Creates a device and a table it masters; returns the GM device and the table id. */
export async function createGmTable(
	gmName = "Bea",
	tableName = "A Sala Escura",
): Promise<{ gm: CreatedDevice; tableId: string }> {
	const gm = await createDevice(gmName);
	const response = await createTable(gm.token, tableName);
	if (response.status !== 201) throw new Error(`createTable failed: ${response.status}`);
	const { tableId } = await response.json<{ tableId: string }>();
	return { gm, tableId };
}

export type CreatedInvite = { code: string; createdAt: number; expiresAt: number };

export function postInvite(token: string, tableId: string): Promise<Response> {
	return call(`/api/tables/${tableId}/invite`, authed(token, { method: "POST" }));
}

export async function createInvite(token: string, tableId: string): Promise<CreatedInvite> {
	const response = await postInvite(token, tableId);
	if (response.status !== 201) throw new Error(`createInvite failed: ${response.status}`);
	return response.json<CreatedInvite>();
}

export function joinWith(token: string, code: string): Promise<Response> {
	return call(`/api/invites/${encodeURIComponent(code)}/join`, authed(token, { method: "POST" }));
}

export function previewInvite(code: string, ip?: string): Promise<Response> {
	return call(
		`/api/invites/${encodeURIComponent(code)}/preview`,
		ip ? { headers: { "cf-connecting-ip": ip } } : undefined,
	);
}

export function ticketFor(token: string, tableId: string): Promise<Response> {
	return call(`/api/tables/${tableId}/ws-ticket`, authed(token, { method: "POST" }));
}

export async function getTicket(token: string, tableId: string): Promise<string> {
	const response = await ticketFor(token, tableId);
	expect(response.status).toBe(200);
	return (await response.json<{ ticket: string }>()).ticket;
}

export function upgrade(tableId: string, ticket: string): Promise<Response> {
	return call(`/api/tables/${tableId}/ws?t=${encodeURIComponent(ticket)}`, {
		headers: { Upgrade: "websocket" },
	});
}

/**
 * An accepted client socket plus every protocol message it has received so far. Plain-text
 * frames that are not JSON (the heartbeat's "pong") go to `texts`.
 */
export type Client = { ws: WebSocket; messages: ServerMessage[]; texts: string[] };

/** Opens the table's live socket the way the app does (ticket, then upgrade; A8 holds). */
export async function connect(token: string, tableId: string): Promise<Client> {
	const response = await upgrade(tableId, await getTicket(token, tableId));
	expect(response.status).toBe(101);
	const ws = response.webSocket!;
	ws.accept();
	const messages: ServerMessage[] = [];
	const texts: string[] = [];
	ws.addEventListener("message", (event) => {
		const data = event.data as string;
		try {
			messages.push(JSON.parse(data) as ServerMessage);
		} catch {
			texts.push(data);
		}
	});
	return { ws, messages, texts };
}

export async function waitFor(check: () => boolean, ms = 2000): Promise<void> {
	const start = Date.now();
	while (!check()) {
		if (Date.now() - start > ms) throw new Error("timed out waiting for a socket message");
		await new Promise((resolve) => setTimeout(resolve, 10));
	}
}

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** POST /chapters for this table (title optional), as the app sends it. */
export function openChapter(
	token: string,
	tableId: string,
	body: { title?: string | null; clientCmdId?: string } = {},
): Promise<Response> {
	return call(
		`/api/tables/${tableId}/chapters`,
		authed(token, json({ clientCmdId: cmdId(), ...body })),
	);
}

/** POST /messages with a story message (narration, action or speech), wire version 2. */
export function postStory(
	token: string,
	tableId: string,
	body: { type: string; text: string; clientCmdId?: string },
): Promise<Response> {
	return call(
		`/api/tables/${tableId}/messages`,
		authed(token, json({ channel: "story", clientCmdId: cmdId(), ...body })),
	);
}

/** POST /messages with a Conversa message (FEED-03). */
export function postConversation(
	token: string,
	tableId: string,
	body: { text: string; clientCmdId?: string },
): Promise<Response> {
	return call(
		`/api/tables/${tableId}/messages`,
		authed(token, json({ channel: "conversation", clientCmdId: cmdId(), ...body })),
	);
}

export async function snapshotOf(token: string, tableId: string): Promise<Snapshot> {
	const response = await call(`/api/tables/${tableId}/snapshot`, authed(token));
	expect(response.status).toBe(200);
	return response.json<Snapshot>();
}

/** Every event a snapshot carries (story window plus Conversa window), by seq. */
export function visibleEvents(snapshot: Snapshot): TableEvent[] {
	return [...(snapshot.story?.page.events ?? []), ...snapshot.conversation.events].sort(
		(a, b) => a.seq - b.seq,
	);
}

/** The seat id of the device in this table (read from its own snapshot). */
export async function seatIdOf(token: string, tableId: string): Promise<string> {
	return (await snapshotOf(token, tableId)).mySeatId;
}

/**
 * A GM (named "Bea") plus the named players already seated through one invite. With
 * `chapter: true` the GM has opened "Sessão 1", so story messages are accepted.
 */
export async function tableWith(
	playerNames: string[],
	options: { chapter?: boolean } = {},
): Promise<{ gm: CreatedDevice; players: CreatedDevice[]; tableId: string }> {
	const { gm, tableId } = await createGmTable();
	const players: CreatedDevice[] = [];
	if (playerNames.length > 0) {
		const { code } = await createInvite(gm.token, tableId);
		for (const name of playerNames) {
			const player = await createDevice(name);
			const joined = await joinWith(player.token, code);
			if (joined.status !== 200) throw new Error(`join failed: ${joined.status}`);
			players.push(player);
		}
	}
	if (options.chapter) {
		const opened = await openChapter(gm.token, tableId);
		if (opened.status !== 201) throw new Error(`openChapter failed: ${opened.status}`);
	}
	return { gm, players, tableId };
}
