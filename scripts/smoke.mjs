// End-to-end smoke over real HTTP and WebSocket against any server (plan 01-11).
// Usage:
//   node scripts/smoke.mjs http://localhost:8787   (or BASE_URL from scripts/with-local-worker.mjs)
//   node scripts/smoke.mjs --prod                  (PRODUCTION_SERVER_URL from apps/desktop/src/config.ts)
// Node built-ins only (global fetch and WebSocket). Prints one pt-BR line per step and exits 1
// on the first failure. Each run creates two throwaway devices and one throwaway table (T-11-01).
import { readFileSync } from "node:fs";

const STEP_TIMEOUT_MS = 5_000;
const OVERALL_TIMEOUT_MS = 30_000;

function ok(message) {
	console.log(`ok: ${message}`);
}

function fail(message) {
	console.error(`falhou: ${message}`);
	process.exit(1);
}

function productionUrl() {
	const configPath = new URL("../apps/desktop/src/config.ts", import.meta.url);
	const source = readFileSync(configPath, "utf8");
	const match = source.match(/PRODUCTION_SERVER_URL\s*=\s*["'`]([^"'`]+)["'`]/);
	if (!match) fail("não achei PRODUCTION_SERVER_URL em apps/desktop/src/config.ts");
	return match[1];
}

const arg = process.argv[2];
const baseUrl = (arg === "--prod" ? productionUrl() : (arg ?? process.env.BASE_URL ?? "")).replace(
	/\/+$/,
	"",
);
if (!/^https?:\/\//.test(baseUrl)) {
	fail("informe o endereço do servidor, ex.: npm run smoke -- http://localhost:8787");
}
const wsBaseUrl = baseUrl.replace(/^http/, "ws");
console.log(`servidor: ${baseUrl}`);

const overall = setTimeout(
	() => fail(`o teste passou de ${OVERALL_TIMEOUT_MS / 1000} s sem terminar`),
	OVERALL_TIMEOUT_MS,
);

const newCmdId = () => crypto.randomUUID().replace(/-/g, "");

async function call(method, path, { token, body } = {}) {
	const headers = {};
	if (token) headers.Authorization = `Bearer ${token}`;
	if (body !== undefined) headers["Content-Type"] = "application/json";
	let response;
	try {
		response = await fetch(`${baseUrl}${path}`, {
			method,
			headers,
			body: body === undefined ? undefined : JSON.stringify(body),
			signal: AbortSignal.timeout(10_000),
		});
	} catch (error) {
		fail(`sem resposta de ${method} ${path} (${error instanceof Error ? error.message : error})`);
	}
	const data = await response.json().catch(() => ({}));
	return { status: response.status, data };
}

async function expectStatus(what, expected, method, path, options) {
	const { status, data } = await call(method, path, options);
	if (status !== expected) {
		fail(`${what}: esperava ${expected}, veio ${status} ${JSON.stringify(data)}`);
	}
	return data;
}

/** Opens a table socket and keeps every parsed server message, so no message is missed. */
function openSocket(label, tableId, ticket) {
	const messages = [];
	const waiters = new Set();
	const ws = new WebSocket(`${wsBaseUrl}/api/tables/${tableId}/ws?t=${encodeURIComponent(ticket)}`);

	ws.addEventListener("message", (event) => {
		let message;
		try {
			message = JSON.parse(String(event.data));
		} catch {
			return;
		}
		messages.push(message);
		for (const waiter of waiters) waiter(message);
	});

	const opened = new Promise((resolve, reject) => {
		ws.addEventListener("open", () => resolve(), { once: true });
		ws.addEventListener("error", () => reject(new Error(`o socket de ${label} deu erro`)), {
			once: true,
		});
		ws.addEventListener("close", () => reject(new Error(`o socket de ${label} fechou`)), {
			once: true,
		});
	});

	/**
	 * Resolves with the first matching message. By default it also looks at messages already
	 * received; with `onlyNew` only messages arriving from now on count.
	 */
	function waitFor(what, predicate, { onlyNew = false } = {}) {
		const found = onlyNew ? undefined : messages.find(predicate);
		if (found) return Promise.resolve(found);
		return new Promise((resolve) => {
			const timer = setTimeout(() => {
				waiters.delete(waiter);
				fail(`${what}: nada chegou em ${STEP_TIMEOUT_MS / 1000} s`);
			}, STEP_TIMEOUT_MS);
			const waiter = (message) => {
				if (!predicate(message)) return;
				clearTimeout(timer);
				waiters.delete(waiter);
				resolve(message);
			};
			waiters.add(waiter);
		});
	}

	return { ws, opened, waitFor };
}

async function connect(label, token, tableId) {
	const { ticket } = await expectStatus(
		`pedir o ingresso do socket (${label})`,
		200,
		"POST",
		`/api/tables/${tableId}/ws-ticket`,
		{ token },
	);
	const socket = openSocket(label, tableId, ticket);
	try {
		await Promise.race([
			socket.opened,
			new Promise((_, reject) =>
				setTimeout(() => reject(new Error("demorou demais")), STEP_TIMEOUT_MS),
			),
		]);
	} catch (error) {
		fail(`conexão ao vivo de ${label}: ${error instanceof Error ? error.message : error}`);
	}
	return socket;
}

const isPresence = (online) => (m) =>
	m?.type === "presence" && Array.isArray(m.online) && online.every((id) => m.online.includes(id));

const hasEvent = (type, text) => (m) =>
	m?.type === "events" && m.events.some((e) => e.type === type && e.body === text);

// 1. Two devices: only a display name (ACCS-03).
const gm = await expectStatus("criar o aparelho do mestre", 201, "POST", "/api/devices", {
	body: { displayName: "Smoke Mestre" },
});
const player = await expectStatus("criar o aparelho do jogador", 201, "POST", "/api/devices", {
	body: { displayName: "Smoke Jogador" },
});
ok("dois aparelhos criados (mestre e jogador)");

// 2. The GM creates a table and an invite.
const { tableId } = await expectStatus("criar a mesa", 201, "POST", "/api/tables", {
	token: gm.token,
	body: { name: "Mesa de fumaça", clientCmdId: newCmdId() },
});
ok(`mesa criada (${tableId})`);

const invite = await expectStatus("gerar o convite", 201, "POST", `/api/tables/${tableId}/invite`, {
	token: gm.token,
});
ok(`convite gerado (${invite.code})`);

// 3. The player previews and joins with the code (ACCS-02, ACCS-03).
const preview = await expectStatus(
	"ver a prévia do convite",
	200,
	"GET",
	`/api/invites/${invite.code}/preview`,
);
if (preview.status !== "ok" || preview.tableName !== "Mesa de fumaça") {
	fail(`prévia do convite inesperada: ${JSON.stringify(preview)}`);
}
ok("a prévia mostra a mesa e o convite válido");

await expectStatus("entrar na mesa com o código", 200, "POST", `/api/invites/${invite.code}/join`, {
	token: player.token,
});
ok("o jogador entrou na mesa com o código");

const gmSnapshot = await expectStatus(
	"ler a mesa (mestre)",
	200,
	"GET",
	`/api/tables/${tableId}/snapshot`,
	{ token: gm.token },
);
const playerSnapshot = await expectStatus(
	"ler a mesa (jogador)",
	200,
	"GET",
	`/api/tables/${tableId}/snapshot`,
	{ token: player.token },
);
const gmSeat = gmSnapshot.mySeatId;
const playerSeat = playerSnapshot.mySeatId;
ok("os dois leem a mesa e têm um lugar nela");

// 4. Both connect live; presence lists both (FEED-07, ACCS-07).
const gmSocket = await connect("mestre", gm.token, tableId);
const playerSocket = await connect("jogador", player.token, tableId);
ok("os dois estão conectados ao vivo");

await gmSocket.waitFor("presença dos dois (mestre)", isPresence([gmSeat, playerSeat]));
await playerSocket.waitFor("presença dos dois (jogador)", isPresence([gmSeat, playerSeat]));
ok("a lista de quem está na mesa mostra os dois");

// 5. Story messages need an open session (Phase 2 D-15): the GM opens "Sessão 1" and the
// player's socket gets the new chapter list (FEED-06).
const refused = await call("POST", `/api/tables/${tableId}/messages`, {
	token: gm.token,
	body: {
		channel: "story",
		type: "narration",
		text: "Cedo demais.",
		to: [],
		clientCmdId: newCmdId(),
	},
});
if (refused.status !== 409 || refused.data?.error !== "no_open_chapter") {
	fail(`narrar sem sessão aberta: esperava 409 no_open_chapter, veio ${refused.status}`);
}
ok("sem sessão aberta, a história ainda não aceita mensagem");

const opened = await expectStatus(
	"o mestre abrir a Sessão 1",
	201,
	"POST",
	`/api/tables/${tableId}/chapters`,
	{
		token: gm.token,
		body: { title: "Fumaça", clientCmdId: newCmdId() },
	},
);
if (opened.number !== 1) fail(`a primeira sessão deveria ser a 1, veio ${opened.number}`);
await playerSocket.waitFor(
	"a lista de sessões chegar ao jogador",
	(m) =>
		m?.type === "chapters" && m.chapters?.items?.some((c) => c.number === 1 && c.closedAt === null),
);
ok("o mestre abriu a Sessão 1 e o jogador recebeu a lista de sessões ao vivo");

// 6. GM narration reaches the player; player action reaches the GM (FEED-01, FEED-02).
const narration = `Narração de fumaça ${Date.now()}`;
await expectStatus("o mestre narrar", 201, "POST", `/api/tables/${tableId}/messages`, {
	token: gm.token,
	body: { channel: "story", type: "narration", text: narration, to: [], clientCmdId: newCmdId() },
});
await playerSocket.waitFor("a narração chegar ao jogador", hasEvent("narration", narration));
ok("a narração do mestre chegou ao jogador ao vivo");

const action = `Ação de fumaça ${Date.now()}`;
await expectStatus("o jogador agir", 201, "POST", `/api/tables/${tableId}/messages`, {
	token: player.token,
	body: { channel: "story", type: "action", text: action, to: [], clientCmdId: newCmdId() },
});
await gmSocket.waitFor("a ação chegar ao mestre", hasEvent("action", action));
ok("a ação do jogador chegou ao mestre ao vivo");

// 7. The player leaves; the GM sees the list without them. Only presence sent after the close
// counts: the GM's first presence (before the player connected) also lacks the player.
const left = gmSocket.waitFor(
	"o jogador sair da lista",
	(m) => m?.type === "presence" && m.online.includes(gmSeat) && !m.online.includes(playerSeat),
	{ onlyNew: true },
);
playerSocket.ws.close(1000, "smoke");
await left;
ok("o jogador fechou e saiu da lista de quem está na mesa");

gmSocket.ws.close(1000, "smoke");
clearTimeout(overall);
ok("teste de fumaça completo");
process.exit(0);
