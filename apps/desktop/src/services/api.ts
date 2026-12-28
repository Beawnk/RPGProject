import {
	activeInviteSchema,
	catchUpPageSchema,
	chaptersResultSchema,
	codePreviewSchema,
	createdDeviceSchema,
	createdTableSchema,
	deviceIdentitySchema,
	errorBodySchema,
	feedPageSchema,
	inviteStateSchema,
	joinResultSchema,
	myTablesSchema,
	openedChapterSchema,
	postedMessageSchema,
	readCursorResultSchema,
	recoveryStateSchema,
	revokeResultSchema,
	snapshotSchema,
	versionsSchema,
	type ActiveInvite,
	type CatchUpPage,
	type ChapterList,
	type CodePreview,
	type CreatedDevice,
	type CreatedTable,
	type DeviceIdentity,
	type EditMessageInput,
	type ErrorCode,
	type FeedPage,
	type InviteState,
	type JoinResult,
	type MyTables,
	type OpenedChapter,
	type PageQuery,
	type PostMessageInput,
	type PostedMessage,
	type ReadCursorResult,
	type RecoveryState,
	type RevokeResult,
	type Schema,
	type Snapshot,
	type Versions,
	wsTicketSchema,
} from "@rpg/core";
import { platform } from "@/platform";

/** Every failure the UI can see: a server error code, or 'network' when no answer arrived. */
export class ApiError extends Error {
	readonly code: ErrorCode | "network";

	constructor(code: ErrorCode | "network") {
		super(code);
		this.name = "ApiError";
		this.code = code;
	}
}

const FINAL_REFUSALS: ReadonlySet<ApiError["code"]> = new Set([
	"not_member",
	"table_not_found",
	"seat_moved",
]);

/** Codes that asking again never changes: they end the table's connection (T-02-05-04). */
export function isFinalRefusal(code: ApiError["code"]): boolean {
	return FINAL_REFUSALS.has(code);
}

type Method = "GET" | "POST" | "PATCH" | "DELETE";

/** WR-58: how long a request may take before it counts as "no answer from the server". */
export const REQUEST_TIMEOUT_MS = 15_000;

let onUnauthorized: (() => void) | null = null;

/**
 * ACCS-04: what to do when the server no longer recognizes this device (any 401). One handler
 * at a time (the store installs it at startup); null removes it.
 */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
	onUnauthorized = handler;
}

/**
 * Sends a request to the API with the device token (when there is one) and parses the answer
 * with the given schema. Any non-2xx answer becomes ApiError with the server's error code;
 * a 401 first calls the unauthorized handler (once per answer).
 */
export async function apiFetch<T>(
	method: Method,
	path: string,
	schema: Schema<T>,
	body?: unknown,
	/** Lets the request go on when the page closes right after it. */
	{ keepalive = false }: { keepalive?: boolean } = {},
): Promise<T> {
	const headers: Record<string, string> = {};
	const token = await platform.tokenStore.get();
	if (token) headers["Authorization"] = `Bearer ${token}`;
	if (body !== undefined) headers["Content-Type"] = "application/json";

	// WR-58: a request that hangs (captive portal, half-open Wi-Fi, an antivirus holding the
	// connection) is aborted after REQUEST_TIMEOUT_MS and reads as "network", like no answer.
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
	let response: Response;
	let json: unknown;
	try {
		try {
			response = await fetch(`${platform.apiBase()}${path}`, {
				method,
				headers,
				body: body === undefined ? undefined : JSON.stringify(body),
				signal: controller.signal,
				...(keepalive && { keepalive }),
			});
		} catch {
			throw new ApiError("network");
		}
		try {
			json = await response.json();
		} catch {
			// Not JSON, or the body was cut off by the timeout: handled below like no body.
			json = undefined;
		}
	} finally {
		clearTimeout(timer);
	}

	if (!response.ok) {
		const parsed = errorBodySchema.safeParse(json);
		const code = parsed.success ? parsed.data.error : null;
		// ACCS-04: the device token is no longer known. (ticket_invalid, the other 401, belongs
		// to the WebSocket upgrade and never means the device is gone.)
		if (response.status === 401 && code !== "ticket_invalid") {
			// WR-52: a late 401 for a token that was already replaced (a new device was created
			// meanwhile) must not forget the new one.
			if ((await platform.tokenStore.get()) === token) onUnauthorized?.();
			throw new ApiError("unauthorized");
		}
		throw new ApiError(code ?? (json === undefined ? "network" : "internal"));
	}
	if (json === undefined) throw new ApiError("internal");
	const parsed = schema.safeParse(json);
	if (!parsed.success) throw new ApiError("internal");
	return parsed.data;
}

/** ACCS-03: creates this device from a display name and stores the token it returns. */
export async function createDevice(displayName: string): Promise<CreatedDevice> {
	const created = await apiFetch("POST", "/api/devices", createdDeviceSchema, { displayName });
	await platform.tokenStore.set(created.token);
	return created;
}

export function getMe(): Promise<DeviceIdentity> {
	return apiFetch("GET", "/api/devices/me", deviceIdentitySchema);
}

/** D-04: the device's new name, in every table it belongs to. */
export function renameDevice(displayName: string): Promise<DeviceIdentity> {
	return apiFetch("PATCH", "/api/devices/me", deviceIdentitySchema, { displayName });
}

/** D-06: every table of this device with its role (GM in one, player in another). */
export function getMyTables(): Promise<MyTables> {
	return apiFetch("GET", "/api/me/tables", myTablesSchema);
}

/** Idempotent per clientCmdId: a retry with the same id never creates a second table. */
export function createTable(name: string, clientCmdId: string): Promise<CreatedTable> {
	return apiFetch("POST", "/api/tables", createdTableSchema, { name, clientCmdId });
}

export function getSnapshot(tableId: string): Promise<Snapshot> {
	return apiFetch("GET", `/api/tables/${encodeURIComponent(tableId)}/snapshot`, snapshotSchema);
}

/** FEED-08, Phase 2 D-27: one page of what this seat missed after the sync cursor. */
export function catchUp(tableId: string, after: number): Promise<CatchUpPage> {
	return apiFetch(
		"GET",
		`/api/tables/${encodeURIComponent(tableId)}/events?after=${after}`,
		catchUpPageSchema,
	);
}

/**
 * FEED-06, Phase 2 D-13: the end of any session, its beginning with `from: "start"`, or the
 * messages right before or after a seq.
 */
export function getChapterPage(
	tableId: string,
	number: number,
	{ before, after, from }: PageQuery = {},
): Promise<FeedPage> {
	const query =
		before !== undefined
			? `?before=${before}`
			: after !== undefined
				? `?after=${after}`
				: from
					? `?from=${from}`
					: "";
	return apiFetch(
		"GET",
		`/api/tables/${encodeURIComponent(tableId)}/chapters/${number}/events${query}`,
		feedPageSchema,
	);
}

/** FEED-03, Phase 2 D-13: the messages of the Conversa right before a seq. */
export function getConversationPage(tableId: string, before: number): Promise<FeedPage> {
	return apiFetch(
		"GET",
		`/api/tables/${encodeURIComponent(tableId)}/conversation/events?before=${before}`,
		feedPageSchema,
	);
}

/** D1: the GM's view of the table invite (players get forbidden). */
export function getInvite(tableId: string): Promise<InviteState> {
	return apiFetch("GET", `/api/tables/${encodeURIComponent(tableId)}/invite`, inviteStateSchema);
}

/** D-18, D-19: a new 7-day code; the previous one stops working. */
export function createInvite(tableId: string): Promise<ActiveInvite> {
	return apiFetch("POST", `/api/tables/${encodeURIComponent(tableId)}/invite`, activeInviteSchema);
}

/** D-18: the GM cancels the active invite; seated players stay. */
export function revokeInvite(tableId: string): Promise<RevokeResult> {
	return apiFetch(
		"DELETE",
		`/api/tables/${encodeURIComponent(tableId)}/invite`,
		revokeResultSchema,
	);
}

const recoveryPath = (tableId: string, seatId: string) =>
	`/api/tables/${encodeURIComponent(tableId)}/seats/${encodeURIComponent(seatId)}/recovery`;

/** D3 (ACCS-05): the active recovery code of a player's seat, for the GM (forbidden to others). */
export function getRecovery(tableId: string, seatId: string): Promise<RecoveryState> {
	return apiFetch("GET", recoveryPath(tableId, seatId), recoveryStateSchema);
}

/** Phase 2 D-21: a new 24-hour code for this seat; the previous one stops working. */
export function createRecovery(tableId: string, seatId: string): Promise<ActiveInvite> {
	return apiFetch("POST", recoveryPath(tableId, seatId), activeInviteSchema);
}

/** The GM cancels the active code of this seat; the person stays where they are. */
export function revokeRecovery(tableId: string, seatId: string): Promise<RevokeResult> {
	return apiFetch("DELETE", recoveryPath(tableId, seatId), revokeResultSchema);
}

/**
 * S2: public, rate-limited preview of a code: an invite (who invited, which table, still valid?)
 * or a recovery code (whose seat, at which table). `kind` tells which.
 */
export function previewInvite(code: string): Promise<CodePreview> {
	return apiFetch("GET", `/api/invites/${encodeURIComponent(code)}/preview`, codePreviewSchema);
}

/**
 * ACCS-03: joins with a normalized code; alreadyMember when this device already has a seat. A
 * recovery code goes the same way and gives its seat back (ACCS-05).
 */
export function joinInvite(code: string): Promise<JoinResult> {
	return apiFetch("POST", `/api/invites/${encodeURIComponent(code)}/join`, joinResultSchema);
}

/**
 * FEED-01 to FEED-04: posts a message to the story or to the Conversa, for the whole table
 * (`to: []`) or whispered to some seats; a retry with the same clientCmdId returns the same event.
 */
export function postMessage(tableId: string, body: PostMessageInput): Promise<PostedMessage> {
	return apiFetch(
		"POST",
		`/api/tables/${encodeURIComponent(tableId)}/messages`,
		postedMessageSchema,
		body,
	);
}

/**
 * FEED-05: the author's new texts for the message `seq`. Answers the stored edit, the same one for
 * a retry with the same clientCmdId.
 */
export function editMessage(
	tableId: string,
	seq: number,
	body: EditMessageInput,
): Promise<PostedMessage> {
	return apiFetch(
		"POST",
		`/api/tables/${encodeURIComponent(tableId)}/messages/${seq}/edits`,
		postedMessageSchema,
		body,
	);
}

/** FEED-05 (Phase 2 D-10): the message before each edit, oldest first; the first is the original. */
export function getVersions(tableId: string, seq: number): Promise<Versions> {
	return apiFetch(
		"GET",
		`/api/tables/${encodeURIComponent(tableId)}/messages/${seq}/versions`,
		versionsSchema,
	);
}

/** FEED-03 (Phase 2 D-29): this seat has read the Conversa up to `seq`. Nobody else learns it. */
export function markConversationRead(tableId: string, seq: number): Promise<ReadCursorResult> {
	return apiFetch(
		"POST",
		`/api/tables/${encodeURIComponent(tableId)}/read-cursor`,
		readCursorResultSchema,
		{ channel: "conversation", seq },
		{ keepalive: true },
	);
}

/**
 * FEED-06 (Phase 2 D-14 to D-16): the GM opens the next session, closing the open one. A retry
 * with the same clientCmdId returns the same session (never two).
 */
export function openChapter(
	tableId: string,
	body: { title: string; clientCmdId: string },
): Promise<OpenedChapter> {
	return apiFetch(
		"POST",
		`/api/tables/${encodeURIComponent(tableId)}/chapters`,
		openedChapterSchema,
		body,
	);
}

/**
 * FEED-06 (Phase 2 D-15, D-16): the GM closes a session, or reopens the last closed one. Both
 * answer the whole list. Asking again changes nothing, so a retry needs no clientCmdId.
 */
async function changeChapter(
	tableId: string,
	number: number,
	command: "close" | "reopen",
): Promise<ChapterList> {
	const { chapters } = await apiFetch(
		"POST",
		`/api/tables/${encodeURIComponent(tableId)}/chapters/${number}/${command}`,
		chaptersResultSchema,
	);
	return chapters;
}

export function closeChapter(tableId: string, number: number): Promise<ChapterList> {
	return changeChapter(tableId, number, "close");
}

export function reopenChapter(tableId: string, number: number): Promise<ChapterList> {
	return changeChapter(tableId, number, "reopen");
}

/**
 * Phase 2 D-35: the GM's new title for a session, open or closed ("" takes it away). Answers the
 * whole list. Asking again changes nothing, so a retry needs no clientCmdId.
 */
export async function renameChapter(
	tableId: string,
	number: number,
	title: string,
): Promise<ChapterList> {
	const { chapters } = await apiFetch(
		"PATCH",
		`/api/tables/${encodeURIComponent(tableId)}/chapters/${number}`,
		chaptersResultSchema,
		{ title },
	);
	return chapters;
}

/** A one-time, 60-second ticket for opening the table's WebSocket (the token never goes in a URL). */
export async function wsTicket(tableId: string): Promise<string> {
	const { ticket } = await apiFetch(
		"POST",
		`/api/tables/${encodeURIComponent(tableId)}/ws-ticket`,
		wsTicketSchema,
	);
	return ticket;
}
