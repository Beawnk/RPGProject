// End-to-end smoke over real HTTP and WebSocket against any server (plans 01-11 and 02-16).
// Usage:
//   node scripts/smoke.mjs http://localhost:8787   (or BASE_URL from scripts/with-local-worker.mjs)
//   node scripts/smoke.mjs --prod                  (PRODUCTION_SERVER_URL from apps/desktop/src/config.ts)
// Node built-ins only (global fetch and WebSocket). Prints one pt-BR line per step and exits 1
// on the first failure. Each run creates four throwaway devices (the GM, two players and the one
// that recovers a seat) and one throwaway table (T-11-01, T-02-16-04).
import { readFileSync } from "node:fs";

const STEP_TIMEOUT_MS = 5_000;
const OVERALL_TIMEOUT_MS = 60_000;
// PROTOCOL_VERSION of packages/core/src/protocol.ts: the room refuses a socket of any other one, so
// a forgotten number here fails at the first socket.
const PROTOCOL_VERSION = 3;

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

/** `text` is the raw body, as it came: the leak check reads it instead of the parsed data. */
async function call(method, path, { token, body } = {}) {
	const headers = {};
	if (token) headers.Authorization = `Bearer ${token}`;
	if (body !== undefined) headers["Content-Type"] = "application/json";
	let response;
	let text;
	try {
		response = await fetch(`${baseUrl}${path}`, {
			method,
			headers,
			body: body === undefined ? undefined : JSON.stringify(body),
			signal: AbortSignal.timeout(10_000),
		});
		text = await response.text();
	} catch (error) {
		fail(`sem resposta de ${method} ${path} (${error instanceof Error ? error.message : error})`);
	}
	let data = {};
	try {
		data = JSON.parse(text);
	} catch {
		// Not JSON: whoever needs the data fails on its status or on a missing field.
	}
	return { status: response.status, data, text };
}

async function expectStatus(what, expected, method, path, options) {
	const { status, data } = await call(method, path, options);
	if (status !== expected) {
		fail(`${what}: esperava ${expected}, veio ${status} ${JSON.stringify(data)}`);
	}
	return data;
}

/**
 * Opens a table socket and keeps every server message, parsed (so no message is missed) and as the
 * raw text of its frame (for the leak check).
 */
function openSocket(label, tableId, ticket) {
	const messages = [];
	const rawFrames = [];
	const waiters = new Set();
	const query = new URLSearchParams({ v: String(PROTOCOL_VERSION), t: ticket });
	const ws = new WebSocket(`${wsBaseUrl}/api/tables/${tableId}/ws?${query}`);

	ws.addEventListener("message", (event) => {
		// A frame that is not text could not be searched, so it never passes as clean.
		if (typeof event.data !== "string") fail(`${label} recebeu algo que não é texto`);
		rawFrames.push(event.data);
		let message;
		try {
			message = JSON.parse(event.data);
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

	return { ws, opened, waitFor, rawFrames };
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

/** The content of a message of one block (FEED-10). */
const blocksOf = (type, text) => [{ type, text }];
const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** A message whose only block has this type and text. */
const hasEvent = (type, text) => (m) =>
	m?.type === "events" &&
	m.events.some((e) => e.type === "message" && sameJson(e.blocks, blocksOf(type, text)));

/** An edit (FEED-05) of the message in `targetSeq`, which had one block of this type. */
const hasEdit = (targetSeq, type, text) => (m) =>
	m?.type === "events" &&
	m.events.some(
		(e) =>
			e.type === "message.edited" &&
			e.targetSeq === targetSeq &&
			sameJson(e.blocks, blocksOf(type, text)),
	);

/** Text nobody else could have written, in plain letters and digits, so JSON never escapes it. */
const uniqueText = (prefix) => `${prefix} ${newCmdId()}`;

async function createDevice(what, displayName) {
	return expectStatus(what, 201, "POST", "/api/devices", { body: { displayName } });
}

/**
 * Posts a message of one block: its `type` and `text`, and the rest of the body of POST /messages
 * without id; `to` (everybody) and `replyTo` (nothing) only when they are not the usual ones.
 */
async function post(what, token, { type, text, ...message }) {
	const { event } = await expectStatus(what, 201, "POST", `/api/tables/${tableId}/messages`, {
		token,
		body: {
			to: [],
			replyTo: null,
			...message,
			blocks: blocksOf(type, text),
			clientCmdId: newCmdId(),
		},
	});
	return event;
}

const readSnapshot = (who, token) =>
	expectStatus(`ler a mesa (${who})`, 200, "GET", `/api/tables/${tableId}/snapshot`, { token });

// 1. The GM and two players: only a display name (ACCS-03). The second player is the third
// device of the leak check.
const gm = await createDevice("criar o aparelho do mestre", "Smoke Mestre");
const player1 = await createDevice("criar o aparelho do jogador 1", "Smoke Jogador 1");
const player2 = await createDevice("criar o aparelho do jogador 2", "Smoke Jogador 2");
ok("três aparelhos criados (mestre e dois jogadores)");

// 2. The GM creates a table and an invite. The code is not printed: the output goes to a public
// repository, and the code still works for days.
const { tableId } = await expectStatus("criar a mesa", 201, "POST", "/api/tables", {
	token: gm.token,
	body: { name: "Mesa de fumaça", clientCmdId: newCmdId() },
});
ok(`mesa criada (${tableId})`);

const invite = await expectStatus("gerar o convite", 201, "POST", `/api/tables/${tableId}/invite`, {
	token: gm.token,
});
ok("convite gerado");

// 3. The players preview and join with the code (ACCS-02, ACCS-03).
const preview = await expectStatus(
	"ver a prévia do convite",
	200,
	"GET",
	`/api/invites/${invite.code}/preview`,
);
if (
	preview.kind !== "invite" ||
	preview.status !== "ok" ||
	preview.tableName !== "Mesa de fumaça"
) {
	fail(`prévia do convite inesperada: ${JSON.stringify(preview)}`);
}
ok("a prévia mostra a mesa e o convite válido");

for (const [who, { token }] of [
	["o jogador 1", player1],
	["o jogador 2", player2],
]) {
	await expectStatus(
		`${who} entrar na mesa com o código`,
		200,
		"POST",
		`/api/invites/${invite.code}/join`,
		{ token },
	);
}
ok("os dois jogadores entraram na mesa com o código");

const gmSeat = (await readSnapshot("mestre", gm.token)).mySeatId;
const seat1 = (await readSnapshot("jogador 1", player1.token)).mySeatId;
const seat2 = (await readSnapshot("jogador 2", player2.token)).mySeatId;
if (new Set([gmSeat, seat1, seat2].filter(Boolean)).size !== 3) {
	fail("cada aparelho deveria ter um lugar só dele na mesa");
}
ok("os três leem a mesa e cada um tem o seu lugar");

// 4. All of them connect live; presence lists the three (FEED-07, ACCS-07).
const gmSocket = await connect("mestre", gm.token, tableId);
const socket1 = await connect("jogador 1", player1.token, tableId);
const socket2 = await connect("jogador 2", player2.token, tableId);
ok("os três estão conectados ao vivo");

const everybody = [
	["o mestre", gmSocket],
	["o jogador 1", socket1],
	["o jogador 2", socket2],
];
for (const [who, socket] of everybody) {
	await socket.waitFor(`${who} ver os três na lista`, isPresence([gmSeat, seat1, seat2]));
}
ok("a lista de quem está na mesa mostra os três");

// 5. Story messages need an open session (Phase 2 D-15): the GM opens "Sessão 1" with a title and
// the players' sockets get the new chapter list (FEED-06).
const refused = await call("POST", `/api/tables/${tableId}/messages`, {
	token: gm.token,
	body: {
		channel: "story",
		blocks: blocksOf("narration", "Cedo demais."),
		to: [],
		replyTo: null,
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
	{ token: gm.token, body: { title: "Fumaça", clientCmdId: newCmdId() } },
);
if (opened.number !== 1) fail(`a primeira sessão deveria ser a 1, veio ${opened.number}`);
for (const [who, socket] of everybody.slice(1)) {
	await socket.waitFor(
		`a Sessão 1 chegar para ${who}`,
		(m) =>
			m?.type === "chapters" &&
			m.chapters?.items?.some((c) => c.number === 1 && c.title === "Fumaça" && c.closedAt === null),
	);
}
ok('o mestre abriu a "Sessão 1: Fumaça" e os jogadores receberam a lista de sessões ao vivo');

// 6. GM narration reaches the players; a player's action reaches the GM (FEED-01, FEED-02).
const narration = uniqueText("Narração de fumaça");
await post("o mestre narrar", gm.token, { channel: "story", type: "narration", text: narration });
for (const [who, socket] of everybody.slice(1)) {
	await socket.waitFor(`a narração chegar para ${who}`, hasEvent("narration", narration));
}
ok("a narração do mestre chegou aos dois jogadores ao vivo");

const actionText = uniqueText("Ação de fumaça");
const action = await post("o jogador 1 agir", player1.token, {
	channel: "story",
	type: "action",
	text: actionText,
});
await gmSocket.waitFor("a ação chegar ao mestre", hasEvent("action", actionText));
ok("a ação do jogador 1 chegou ao mestre ao vivo");

// An action and a speech sent together are one event, in the order written (FEED-10).
const together = [
	...blocksOf("action", uniqueText("Ação junta")),
	...blocksOf("speech", uniqueText("Fala junta")),
];
const { event: joined } = await expectStatus(
	"o jogador 1 agir e falar de uma vez",
	201,
	"POST",
	`/api/tables/${tableId}/messages`,
	{
		token: player1.token,
		body: {
			channel: "story",
			blocks: together,
			to: [],
			replyTo: null,
			clientCmdId: newCmdId(),
		},
	},
);
const bothBlocks = (m) =>
	m?.type === "events" &&
	m.events.some((e) => e.type === "message" && sameJson(e.blocks, together));
await gmSocket.waitFor("a ação com fala chegar ao mestre", bothBlocks);
await socket2.waitFor("a ação com fala chegar ao jogador 2", bothBlocks);
ok("uma ação com uma fala chegou ao mestre e ao jogador 2 como uma mensagem só, em ordem");

// An answer carries what the original says, never its bare reference (FEED-11).
const answerText = uniqueText("Resposta de fumaça");
await post("o jogador 2 responder à ação", player2.token, {
	channel: "story",
	type: "speech",
	text: answerText,
	replyTo: action.seq,
});
const quoting = { seq: action.seq, seatId: seat1, excerpt: actionText, textSeq: action.seq };
await gmSocket.waitFor(
	"a resposta chegar ao mestre com o trecho da ação",
	(m) =>
		hasEvent("speech", answerText)(m) &&
		m.events.some((e) => sameJson(e.reply, quoting) && !("replyTo" in e)),
);
ok("a resposta do jogador 2 à ação do jogador 1 chegou ao mestre com o trecho dela");

// 7. The Conversa, outside the story (FEED-03).
const chat = uniqueText("Conversa de fumaça");
await post("o jogador 2 escrever na Conversa", player2.token, {
	channel: "conversation",
	type: "ooc",
	text: chat,
});
for (const [who, socket] of everybody) {
	await socket.waitFor(`a mensagem da Conversa chegar para ${who}`, hasEvent("ooc", chat));
}
ok("a mensagem do jogador 2 na Conversa chegou a todos");

// 8. Whispers from the GM to player 1, one in the story and one in the Conversa, each followed by
// a public message on the same channel (FEED-04, ACCS-06, D-26, T-02-16-02). The room sends in
// order, so whoever holds the public message was already past the whisper.
const canary = { story: uniqueText("Canário"), conversation: uniqueText("Canário") };
const marker = { story: uniqueText("Aviso"), conversation: uniqueText("Aviso") };
const narrate = { channel: "story", type: "narration" };
const talk = { channel: "conversation", type: "ooc" };
const to = [seat1];
const secret = await post("o mestre sussurrar", gm.token, {
	...narrate,
	text: canary.story,
	to,
});
await post("o mestre sussurrar na Conversa", gm.token, { ...talk, text: canary.conversation, to });

// Answers to the whisper of the story that the room refuses (FEED-11, Phase 2.1 D-10): more people
// than the whisper has, or somebody who is not in it. Each one has a text of its own, which must
// reach nobody, the GM included.
const refusedTexts = [];

/** Sends one of them and gives back the raw body of the refusal. */
async function refusedAnswer(what, token, to) {
	const text = uniqueText("Recusada");
	refusedTexts.push(text);
	const answer = await call("POST", `/api/tables/${tableId}/messages`, {
		token,
		body: {
			channel: "story",
			blocks: blocksOf("speech", text),
			to,
			replyTo: secret.seq,
			clientCmdId: newCmdId(),
		},
	});
	if (answer.status !== 409 || answer.data?.error !== "reply_unavailable") {
		fail(`${what}: esperava 409 reply_unavailable, veio ${answer.status} ${answer.text}`);
	}
	return answer.text;
}

const toEverybody = await refusedAnswer("responder ao sussurro para todos", player1.token, []);
ok("o servidor recusa a resposta a um sussurro que iria para a mesa toda");
const oneMore = await refusedAnswer("responder com o jogador 2 junto", player1.token, [
	gmSeat,
	seat2,
]);
ok("o servidor recusa a resposta que leva o jogador 2 para dentro do sussurro");
// Player 2 guesses the seq and even the right people: the answer is the same as for the others, so
// the refusal says nothing about the message.
const outsider = await refusedAnswer("o jogador 2 responder ao sussurro", player2.token, [
	gmSeat,
	seat1,
]);
if (outsider !== toEverybody || outsider !== oneMore) {
	fail(`as três recusas deveriam ser iguais: ${toEverybody} | ${oneMore} | ${outsider}`);
}
ok("o jogador 2, que não recebeu o sussurro, ouve exatamente a mesma recusa");

/** Fails when what somebody received holds the text of a refused answer. */
function expectNeverSent(where, text) {
	for (const refusedText of refusedTexts) {
		if (text.includes(refusedText.split(" ")[1])) fail(`${where} tem uma resposta recusada`);
	}
}

// The accepted answer. Its text goes into `canary`, so expectClean looks for it in everything
// player 2 receives.
canary.answer = uniqueText("Canário");
await post("o jogador 1 responder ao sussurro", player1.token, {
	channel: "story",
	type: "speech",
	text: canary.answer,
	to: [gmSeat],
	replyTo: secret.seq,
});
const quotingSecret = {
	seq: secret.seq,
	seatId: gmSeat,
	excerpt: canary.story,
	textSeq: secret.seq,
};
const answersSecret = (m) =>
	hasEvent("speech", canary.answer)(m) && m.events.some((e) => sameJson(e.reply, quotingSecret));
await gmSocket.waitFor("a resposta ao sussurro chegar ao mestre", answersSecret);
await socket1.waitFor("a resposta ao sussurro chegar ao jogador 1", answersSecret);
ok("a resposta do jogador 1 ao sussurro chegou a ele e ao mestre, com o trecho");

await post("o mestre avisar na Conversa", gm.token, { ...talk, text: marker.conversation });
await post("o mestre narrar para todos", gm.token, { ...narrate, text: marker.story });

await socket1.waitFor("o sussurro chegar ao jogador 1", hasEvent("narration", canary.story));
await socket1.waitFor(
	"o sussurro da Conversa chegar ao jogador 1",
	hasEvent("ooc", canary.conversation),
);
ok("os sussurros do mestre (na história e na Conversa) chegaram ao jogador 1 ao vivo");

/** Fails when a text the third device received holds any part of a whisper. */
function expectClean(where, text) {
	for (const secret of Object.values(canary)) {
		// The random part alone, so a changed prefix does not hide it.
		if (text.includes(secret.split(" ")[1])) fail(`VAZAMENTO: ${where} tem o texto do sussurro`);
	}
}

/** The raw frames of the third device: they must hold the public messages and no whisper. */
function checkLiveOfPlayer2() {
	const frames = socket2.rawFrames.join("\n");
	for (const text of Object.values(marker)) {
		if (!frames.includes(text)) fail("o que chegou ao vivo ao jogador 2 não tem o aviso público");
	}
	expectClean("o que chegou ao vivo ao jogador 2", frames);
}

await socket2.waitFor(
	"o aviso da Conversa chegar ao jogador 2",
	hasEvent("ooc", marker.conversation),
);
await socket2.waitFor("o aviso chegar ao jogador 2", hasEvent("narration", marker.story));
checkLiveOfPlayer2();
ok("ao vivo, o jogador 2 recebeu os avisos públicos e nada dos sussurros nem da resposta");

// The last public message came after the three refusals: who holds it would hold them too.
for (const [who, socket] of everybody) {
	await socket.waitFor(`o aviso chegar para ${who}`, hasEvent("narration", marker.story));
	expectNeverSent(`o que chegou ao vivo para ${who}`, socket.rawFrames.join("\n"));
}

// The same rules as READ_PATHS (apps/server/test/helpers.ts): the exact status first, then the
// public message, and only then the whisper. So a failed or empty read never passes as a clean
// one, and player 1, who must find the whispers in the same reads, proves that they were there.
const BOTH = ["story", "conversation"];
const reads = [
	{ name: "a abertura da mesa", path: "snapshot", channels: BOTH },
	{ name: "a página da Sessão 1", path: "chapters/1/events", channels: ["story"] },
	{
		name: "a página da Conversa",
		path: `conversation/events?before=${Number.MAX_SAFE_INTEGER}`,
		channels: ["conversation"],
	},
	{ name: "a busca desde o começo", path: "events?after=0", channels: BOTH },
	// From the whisper on: the answer comes without its original, so the only place where the
	// secret of the story is in this read is the excerpt.
	{
		name: "a busca a partir do sussurro",
		path: `events?after=${secret.seq}`,
		channels: BOTH,
		without: secret.seq,
	},
];

async function checkReads(who, token, { mayRead }) {
	for (const { name, path, channels, without } of reads) {
		const where = `${name} (${who})`;
		const { status, data, text } = await call("GET", `/api/tables/${tableId}/${path}`, { token });
		if (status !== 200) fail(`${where}: esperava 200, veio ${status} ${text}`);
		if (without !== undefined && data.events?.some((e) => e.seq === without)) {
			fail(`${where} não deveria trazer a mensagem original`);
		}
		for (const channel of channels) {
			if (!text.includes(marker[channel])) fail(`${where} não tem o aviso público`);
			if (mayRead && !text.includes(canary[channel])) fail(`${where} não tem o sussurro`);
		}
		if (mayRead && channels.includes("story") && !text.includes(canary.answer)) {
			fail(`${where} não tem a resposta ao sussurro`);
		}
		if (!mayRead) expectClean(where, text);
		expectNeverSent(where, text);
	}
}

await checkReads("jogador 1", player1.token, { mayRead: true });
ok("nas cinco leituras da mesa, o jogador 1 encontra os sussurros e a resposta");
await checkReads("jogador 2", player2.token, { mayRead: false });
ok(
	"nas mesmas cinco leituras, o jogador 2 encontra os avisos públicos e nada dos sussurros nem da resposta",
);
ok("nenhuma das três respostas recusadas chegou a alguém, nem ao vivo nem nas leituras");

// 9. Player 1 edits the action; everybody gets the new text and may read both (FEED-05).
const editedText = uniqueText("Ação corrigida");
await expectStatus(
	"o jogador 1 editar a ação",
	201,
	"POST",
	`/api/tables/${tableId}/messages/${action.seq}/edits`,
	{ token: player1.token, body: { texts: [editedText], clientCmdId: newCmdId() } },
);
for (const [who, socket] of everybody) {
	await socket.waitFor(`a edição chegar para ${who}`, hasEdit(action.seq, "action", editedText));
}
ok("o jogador 1 editou a ação e todos receberam o texto novo ao vivo");

const { versions } = await expectStatus(
	"o jogador 2 abrir as versões",
	200,
	"GET",
	`/api/tables/${tableId}/messages/${action.seq}/versions`,
	{ token: player2.token },
);
const contents = versions?.map((version) => version.blocks);
if (!sameJson(contents, [blocksOf("action", actionText), blocksOf("action", editedText)])) {
	fail(`as versões da ação deveriam ser a original e a editada: ${JSON.stringify(versions)}`);
}
ok("as versões da mensagem mostram os dois textos, o original e o editado");

// The message of two blocks: an edit sends one text for each, and a version is the whole message
// (Phase 2.1 D-05).
const corrected = [
	...blocksOf("action", uniqueText("Ação junta corrigida")),
	...blocksOf("speech", uniqueText("Fala junta corrigida")),
];
const { event: joinedEdit } = await expectStatus(
	"o jogador 1 editar a ação com fala",
	201,
	"POST",
	`/api/tables/${tableId}/messages/${joined.seq}/edits`,
	{
		token: player1.token,
		body: { texts: corrected.map((block) => block.text), clientCmdId: newCmdId() },
	},
);
for (const [who, socket] of everybody) {
	await socket.waitFor(
		`a edição dos dois blocos chegar para ${who}`,
		(m) =>
			m?.type === "events" &&
			m.events.some(
				(e) =>
					e.type === "message.edited" &&
					e.targetSeq === joined.seq &&
					sameJson(e.blocks, corrected),
			),
	);
}
const joinedVersions = await expectStatus(
	"o jogador 2 abrir as versões da ação com fala",
	200,
	"GET",
	`/api/tables/${tableId}/messages/${joined.seq}/versions`,
	{ token: player2.token },
);
const wholeMessages = joinedVersions.versions?.map((version) => version.blocks);
if (!sameJson(wholeMessages, [together, corrected])) {
	fail(`as versões deveriam ser as duas mensagens inteiras: ${JSON.stringify(joinedVersions)}`);
}
ok("a edição dos dois blocos chegou a todos e as versões mostram duas mensagens inteiras");

// 10. Player 1 drops; the GM sees the list without them. Only presence sent after the close
// counts: the GM's first presence (before the players connected) also lacks player 1.
const cursor = joinedEdit.seq;
const left = gmSocket.waitFor(
	"o jogador 1 sair da lista",
	(m) => m?.type === "presence" && m.online.includes(gmSeat) && !m.online.includes(seat1),
	{ onlyNew: true },
);
socket1.ws.close(1000, "smoke");
await left;
ok("a conexão do jogador 1 caiu e ele saiu da lista de quem está na mesa");

// 11. Meanwhile the GM narrates twice and closes the session; player 1 asks for what is missing
// from the old cursor and gets those three events, once each (FEED-08, D-27).
const missed = [];
for (const text of [uniqueText("Enquanto isso"), uniqueText("E depois")]) {
	missed.push(await post("o mestre narrar sem o jogador 1", gm.token, { ...narrate, text }));
}
const closed = await expectStatus(
	"o mestre encerrar a Sessão 1",
	200,
	"POST",
	`/api/tables/${tableId}/chapters/1/close`,
	{ token: gm.token },
);
if (typeof closed.chapters?.items?.[0]?.closedAt !== "number") {
	fail(`a Sessão 1 deveria estar encerrada: ${JSON.stringify(closed)}`);
}
await socket2.waitFor(
	"o encerramento chegar ao jogador 2",
	(m) => m?.type === "events" && m.events.some((e) => e.type === "chapter.closed"),
);
ok("o mestre narrou mais duas vezes e encerrou a Sessão 1");

const caughtUp = await expectStatus(
	"o jogador 1 buscar o que perdeu",
	200,
	"GET",
	`/api/tables/${tableId}/events?after=${cursor}`,
	{ token: player1.token },
);
const summary = (events) => JSON.stringify(events?.map((e) => [e.type, e.blocks]));
const wanted = summary([...missed, { type: "chapter.closed", blocks: [] }]);
if (summary(caughtUp.events) !== wanted || caughtUp.scannedThrough !== caughtUp.headSeq) {
	fail(`o jogador 1 deveria receber ${wanted}, veio ${JSON.stringify(caughtUp)}`);
}
ok("ao voltar, o jogador 1 recebeu exatamente os três eventos que perdeu");

// 12. The GM's code gives player 1's seat to a new device, and the old one loses it (ACCS-05).
const recovery = await expectStatus(
	"gerar o código de recuperação",
	201,
	"POST",
	`/api/tables/${tableId}/seats/${seat1}/recovery`,
	{ token: gm.token },
);
const newDevice = await createDevice("criar o aparelho novo", "Smoke Aparelho novo");
const recoveryPreview = await expectStatus(
	"ver a prévia do código de recuperação",
	200,
	"GET",
	`/api/invites/${recovery.code}/preview`,
	{ token: newDevice.token },
);
if (
	recoveryPreview.kind !== "recovery" ||
	recoveryPreview.status !== "ok" ||
	recoveryPreview.seatName !== "Smoke Jogador 1"
) {
	fail(`prévia da recuperação inesperada: ${JSON.stringify(recoveryPreview)}`);
}
ok("o mestre gerou um código de recuperação e a prévia mostra o lugar do jogador 1");

await expectStatus(
	"recuperar o lugar com o código",
	200,
	"POST",
	`/api/invites/${recovery.code}/join`,
	{ token: newDevice.token },
);
const recovered = await readSnapshot("aparelho novo", newDevice.token);
if (recovered.mySeatId !== seat1) {
	fail(`o aparelho novo deveria estar no lugar ${seat1}, veio ${recovered.mySeatId}`);
}
ok("o aparelho novo usou o código e está no lugar do jogador 1");

const old = await call("GET", `/api/tables/${tableId}/snapshot`, { token: player1.token });
if (old.status !== 410 || old.data?.error !== "seat_moved") {
	fail(`o aparelho antigo: esperava 410 seat_moved, veio ${old.status} ${old.text}`);
}
ok("o aparelho antigo é avisado de que o lugar mudou");

// Everything that reached the third device since the whispers, checked once more.
checkLiveOfPlayer2();
ok("até o fim, nada dos sussurros chegou ao jogador 2");

gmSocket.ws.close(1000, "smoke");
socket2.ws.close(1000, "smoke");
clearTimeout(overall);
ok("teste de fumaça completo");
process.exit(0);
