// Measures and photographs the app's screens in a headless browser (Phase 2.2, D-02: nothing moves).
// It builds the web version into a temporary folder and serves it with made-up /api answers, so
// there is no Worker, no database and no account, and two runs give the same result.
// Usage: node scripts/ui-measure.mjs <mode>
//   layout --out <file>       writes the position of every region and control, 6 screens x 4 widths
//   diff <baseline.json>      measures again; exits 1 when something moved, appeared or disappeared
//   shots [--out <dir>] [--only a,b] [--off] [--reduced] [--size WxH]
//                             saves PNG files (--off: ornaments off; --reduced: reduced motion)
//   ornaments [--only a,b]    exits 1 when turning the ornaments off moves anything, or when the
//                             photos with and without them are equal (they are not being painted)
//   text                      at 360px: exits 1 when a pt-BR letter is not drawn by the Quicksand,
//                             or when a label does not fit its place with a full table
//                             (--out: also saves a picture of each label)
//   themes                    exits 1 when a screen changes with the light or dark theme of the
//                             system, when the keyboard focus draws no outline, or when Shift
//                             after a click draws one
//   phone [--out <dir>]       at 360px with a finger (touch emulation): the composer's buttons drawn
//                             at 36px and answering a touch 4px outside, none covering a neighbour,
//                             the line of actions and the width that does not change while sending;
//                             then the same 36px with a mouse, at 360 and 1280px; and the menu of
//                             a held message: where it goes, its sizes, the blurred background and
//                             a touch outside that closes only it; and the quote and the band of an
//                             answer with the longest name and an excerpt without a space
//                             (--out: also saves a picture of each state)
//   motion                    exits 1 when an ornament moves under reduced motion, does not move
//                             without it, or does not stop while the page is hidden
//   prints [--out <dir>]      the pictures of the README and of the portfolio (docs/prints), with a
//                             made-up scene; run it again when the look changes
//   perf [--out <file>]       what the ornaments cost, at rest and while a full feed scrolls with a
//                             slower processor; exits 1 outside the pass line. Needs a quiet
//                             machine, for about three minutes
// Screens: welcome, join, create, tables, table-gm, table-player.
// UI_BROWSER points to another Chromium. Node built-ins only. Only the processes started here are
// stopped, by their own PID, and the temporary folders are deleted at the end.
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const BROWSER =
	process.env.UI_BROWSER ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const BUILD_TIMEOUT_MS = 120_000;
const BROWSER_START_TIMEOUT_MS = 20_000;
const COMMAND_TIMEOUT_MS = 30_000;
const SETTLE_TIMEOUT_MS = 15_000;
const TOLERANCE_PX = 1;
const PHOTO_ATTEMPTS = 4;
const PERF_FILE = ".planning/phases/02.2-visual-padrao-estrelas/02.2-performance.json";
const KASPERSKY_HINT = "suspeite primeiro do Kaspersky bloqueando o navegador ou o node";
const isWindows = process.platform === "win32";
const repoDir = fileURLToPath(new URL("..", import.meta.url));

const SIZES = [
	[360, 740],
	[1024, 768],
	[1200, 800],
	[1920, 1080],
];

const TABLE_ID = "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e";
const SCREENS = {
	welcome: { hash: "#/", named: false },
	join: { hash: "#/entrar" },
	create: { hash: "#/criar" },
	tables: { hash: "#/mesas" },
	"table-gm": { hash: `#/mesa/${TABLE_ID}`, seatId: "gm" },
	"table-player": { hash: `#/mesa/${TABLE_ID}`, seatId: "p1" },
};

/**
 * What the UI-SPEC lets move ("Spacing Scale", exceptions to D-02). Nothing else is tolerated.
 * - renamed: a control that may have a new name (old key: new key);
 * - mayAppear: controls that may exist now and did not before, on any screen;
 * - moves: a key of one screen that may be `dx`/`dy` away or have `dw`/`dh` more width or
 *   height, optionally only below a window width, from a width on, or at the widths in `at`.
 */
const EXCEPTIONS = [
	{
		uiSpec: 1,
		reason: "o ⋯ entra em todas as telas (D-04) e empurra 52px o que estava no canto",
		renamed: { "button:Mais opções da mesa": "button:Mais opções" },
		mayAppear: ["button:Mais opções"],
		moves: [
			{ screen: "tables", key: /^button:Você: Bea$/, dx: -52 },
			{ screen: "table-player", key: /^button:(Conversa|Participantes)\b/, dx: -52, below: 1024 },
			{ screen: "table-player", key: /^h1$/, dw: -52 },
		],
	},
	{
		uiSpec: 5,
		reason: "a Quicksand, no peso 500, é mais larga: quebra duas frases e alarga alguns textos",
		renamed: {},
		mayAppear: [],
		moves: [
			// Join, 1024px or more: "Recebeu um código de recuperação? Use este mesmo campo." takes a
			// second line, and what is below it goes 20px down. "Trocar nome" also starts after a
			// wider text.
			{ screen: "join", key: /^(\[data-slot=card\]|form)$/, dh: 20, from: 1024 },
			{ screen: "join", key: /^button:Entrar na mesa$/, dy: 20, from: 1024 },
			{ screen: "join", key: /^button:Trocar nome$/, dx: 14.2, dy: 20, dw: 6.2, from: 1024 },
			// Table, 360px: "Sem conexão. Seu texto fica guardado aqui." (composer, while the table
			// opens) takes a second line. The feed goes to its end with that taller composer, so the
			// messages stay scrolled 20px further. The final layout is the same.
			{ screen: "table-gm", key: /^header#\d+$/, dy: -20, at: [360] },
			{ screen: "table-player", key: /^header#\d+$/, dy: -20, at: [360] },
			// Widths only, nothing wraps. The table's name starts after "Minhas mesas" (1024px or more), which grew 4.3px;
			// the player's also gives the ⋯ its 52px (exception 1).
			{ screen: "table-gm", key: /^h1$/, dx: 4.3, dw: -4.3, from: 1024 },
			{ screen: "table-player", key: /^h1$/, dx: 4.3, dw: -56.3, from: 1024 },
		],
	},
	{
		uiSpec: "Abas do mestre",
		reason: "as abas do mestre viraram botões de 36px, alinhados com as mensagens (autora)",
		renamed: {},
		mayAppear: [],
		// From 1200px on the bar is wider than the column, and the scrollbar moves its middle.
		moves: [
			...[
				{ dx: 0, at: [360, 1024] },
				{ dx: -7.5, at: [1200, 1920] },
			].flatMap(({ dx, at }) => [
				{ screen: "table-gm", key: /^\[role=tablist\]$/, dx, dy: 6, dw: 9.9, dh: -11, at },
				{ screen: "table-gm", key: /^button:História$/, dx, dy: 6, dh: -11, at },
				{
					screen: "table-gm",
					key: /^button:Sussurros$/,
					dx: dx + 8.2,
					dy: 6,
					dw: 1.8,
					dh: -11,
					at,
				},
			]),
		],
	},
];

const MODES = {
	layout: { run: runLayout, options: { out: { type: "string" } } },
	diff: { run: runDiff, options: {}, file: true },
	shots: {
		run: runShots,
		options: {
			out: { type: "string" },
			only: { type: "string" },
			off: { type: "boolean" },
			reduced: { type: "boolean" },
			size: { type: "string" },
		},
	},
	ornaments: { run: runOrnaments, options: { only: { type: "string" } } },
	text: { run: runText, options: { out: { type: "string" } } },
	themes: { run: runThemes, options: {} },
	phone: { run: runPhone, options: { out: { type: "string" } } },
	motion: { run: runMotion, options: {} },
	prints: { run: runPrints, options: { out: { type: "string" } } },
	perf: { run: runPerf, options: { out: { type: "string" } } },
};

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

function ok(message) {
	console.log(`ok: ${message}`);
}

/** A mode that finished and has bad news: the message, and exit code 1. */
function fail(message) {
	console.error(`falhou: ${message}`);
	return 1;
}

function usage(problem) {
	console.error(
		`${problem}\nuso: node scripts/ui-measure.mjs <layout|diff|shots|ornaments|text|themes|phone|motion|prints|perf>`,
	);
	console.error("  layout --out <arquivo>");
	console.error("  diff <referencia.json>");
	console.error("  shots [--out <pasta>] [--only a,b] [--off] [--reduced] [--size LxA]");
	console.error("  ornaments [--only a,b]");
	console.error("  text [--out <pasta>]");
	console.error("  themes");
	console.error("  phone [--out <pasta>]");
	console.error("  motion");
	console.error("  prints [--out <pasta>]");
	console.error("  perf [--out <arquivo>]");
	console.error(`telas: ${Object.keys(SCREENS).join(", ")}`);
	process.exit(2);
}

// ---------------------------------------------------------------------------------------------
// What this script starts, and how it is always undone

const children = new Set();
const temporaryDirs = new Set();

function start(command, args, options) {
	const child = spawn(command, args, options);
	children.add(child);
	child.once("exit", () => children.delete(child));
	return child;
}

function makeTemporaryDir(name) {
	const dir = mkdtempSync(join(tmpdir(), `ui-measure-${name}-`));
	temporaryDirs.add(dir);
	return dir;
}

/** Synchronous on purpose: it also runs on SIGINT. */
function cleanUp() {
	for (const child of children) {
		if (child.pid === undefined) continue;
		if (isWindows) {
			spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
		} else {
			child.kill("SIGKILL");
		}
	}
	children.clear();
	for (const dir of temporaryDirs) {
		try {
			rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
		} catch (error) {
			console.error(`aviso: não consegui apagar ${dir} (${error.message})`);
		}
	}
	temporaryDirs.clear();
}

process.on("SIGINT", () => {
	cleanUp();
	process.exit(130);
});

// ---------------------------------------------------------------------------------------------
// The app: build, made-up answers and server

async function buildApp() {
	const outDir = makeTemporaryDir("dist");
	const vite = start(
		process.execPath,
		[join(repoDir, "node_modules/vite/bin/vite.js"), "build", "--outDir", outDir],
		{ cwd: join(repoDir, "apps/desktop"), stdio: ["ignore", "pipe", "pipe"] },
	);
	let output = "";
	for (const stream of [vite.stdout, vite.stderr]) {
		stream.setEncoding("utf8");
		stream.on("data", (chunk) => (output += chunk));
	}
	const code = await new Promise((done, reject) => {
		const timer = setTimeout(
			() => reject(new Error(`o build passou de ${BUILD_TIMEOUT_MS / 1000} s (${KASPERSKY_HINT})`)),
			BUILD_TIMEOUT_MS,
		);
		vite.once("error", reject);
		vite.once("close", (exitCode) => {
			clearTimeout(timer);
			done(exitCode);
		});
	});
	if (code !== 0) throw new Error(`o build não terminou:\n${output}`);

	const assets = join(outDir, "assets");
	const css = readdirSync(assets)
		.filter((name) => name.endsWith(".css"))
		.map((name) => readFileSync(join(assets, name), "utf8"))
		.join("");
	if (css.includes("data:font")) {
		throw new Error("fonte embutida no CSS: a CSP (font-src 'self') a bloqueia");
	}
	// A preload of another address downloads a file nobody uses, and the font comes late.
	const html = readFileSync(join(outDir, "index.html"), "utf8");
	const preloaded = (html.match(/<link\b[^>]*\bas="font"[^>]*>/g) ?? []).map(
		(link) => /\bhref="([^"]+)"/.exec(link)?.[1],
	);
	if (preloaded.length === 0 || !preloaded.every((href) => css.includes(href))) {
		throw new Error(`o preload da fonte não é o arquivo que o CSS usa: ${preloaded.join(", ")}`);
	}
	return outDir;
}

/** Same field names as apps/desktop/src/test/fixtures.ts. */
const T0 = Date.UTC(2026, 11, 24, 20, 0);
const seat = (id, role, displayName, joinedAt) => ({
	id,
	role,
	kind: "human",
	displayName,
	joinedAt,
	status: "active",
});
const seats = {
	revision: 1,
	items: [
		seat("gm", "gm", "Bea", 1),
		seat("p1", "player", "Marina", 2),
		seat("p2", "player", "Lucas", 3),
		seat("p3", "player", "Caio", 4),
	],
};
const chapters = {
	revision: 1,
	items: [{ number: 1, title: "O porão", openedAt: T0, closedAt: null }],
};
const STORY_KINDS = [
	["narration", "gm", "No fim da escada, uma porta de madeira inchada pela umidade."],
	["action", "p1", "Encosto a mão na porta e espero o rangido parar."],
	["speech", "p2", "Espera! A gente nem sabe o que tem aí dentro."],
];
/** A message of one block of this `type`, or a line of the system (its type has a dot, no text). */
const event = (seq, type, seatId, body, chapterNumber = 1) => ({
	seq,
	type: type.includes(".") ? type : "message",
	seatId,
	blocks: type.includes(".") ? [] : [{ type, text: body }],
	createdAt: T0 + seq * 60_000,
	chapterNumber,
	audience: { kind: "table" },
	targetSeq: null,
	reply: null,
});
const page = (events) => ({
	events,
	hasMoreBefore: false,
	hasMoreAfter: false,
	beforeCursor: events[0].seq,
	afterCursor: events.at(-1).seq,
});
const storyOf = (length, firstSeq) =>
	Array.from({ length }, (_, i) => event(i + firstSeq, ...STORY_KINDS[i % 3]));
const conversation = [event(50, "ooc", "p1", "Alguém quer pizza?", null)];
const FEED = { story: storyOf(45, 3), headSeq: 60 };
/** The feed of `perf`: longer than a session usually is on the screen. */
const FULL_FEED = { story: storyOf(150, 61), headSeq: 220 };
/** The most a label has to hold (mode `text`): 7 seats online and 12 messages not read yet. */
const CROWD = [
	...seats.items,
	...["Ana", "Davi", "Júlia"].map((name, i) => seat(`p${i + 4}`, "player", name, i + 5)),
];
const CROWDED_FEED = {
	story: FEED.story,
	headSeq: 70,
	people: { revision: 1, items: CROWD },
	online: CROWD.map(({ id }) => id),
	talk: Array.from({ length: 12 }, (_, i) =>
		event(50 + i, "ooc", `p${1 + (i % 6)}`, "Alguém quer pizza?", null),
	),
	readSeq: 49,
	// The server stops counting at UNREAD_CAP (core), and the pill shows "9+".
	unread: 10,
};

const whisperTo = (to, said) => ({ ...said, audience: { kind: "whisper", to } });
/** `said` answering `original`, with the excerpt the server would send (excerptOf of core). */
const answers = (original, said) => ({
	...said,
	reply: {
		seq: original.seq,
		seatId: original.seatId,
		excerpt: original.blocks
			.map(({ type, text }) => (type === "speech" ? `“${text}”` : text))
			.join(" "),
		textSeq: original.seq,
	},
});
/** An action and a speech in one message (FEED-10). */
const actionAndSpeech = (seq, seatId, action, speech, chapterNumber) => ({
	...event(seq, "action", seatId, action, chapterNumber),
	blocks: [
		{ type: "action", text: action },
		{ type: "speech", text: speech },
	],
});

/** The widest name there can be, and an excerpt as long as it gets, with no place to break. */
const LONG_NAME = "W".repeat(32);
const LONG_WORD = "a".repeat(200);
const longAction = event(3, "action", "p2", LONG_WORD);
const longTalk = event(50, "ooc", "p2", LONG_WORD, null);
const LONG_QUOTE_FEED = {
	story: [longAction, answers(longAction, event(4, "speech", "p1", "Já vou."))],
	talk: [longTalk, answers(longTalk, event(51, "ooc", "p1", "Já vou.", null))],
	headSeq: 70,
	people: {
		revision: 1,
		items: seats.items.map((each) =>
			each.id === "p2" ? { ...each, displayName: LONG_NAME } : each,
		),
	},
};

/** The scene of `prints`: invented for the pictures, nobody's real table. */
const stopAtTheDoor = actionAndSpeech(
	8,
	"p1",
	"Seguro o braço do Lucas e aponto a lanterna para o tapete.",
	"Ninguém pisa aí.",
	2,
);
const SCENE = {
	tableName: "O Farol de Santa Luzia",
	online: ["gm", "p1", "p2"],
	story: [
		event(
			3,
			"narration",
			"gm",
			"A chuva aperta quando vocês chegam ao farol. A porta está entreaberta, e lá dentro alguém cantarola.",
			2,
		),
		event(4, "action", "p1", "Empurro a porta devagar, com a lanterna apontada para o chão.", 2),
		event(5, "speech", "p2", "Se for o faroleiro, eu falo com ele. Se não for, a gente corre.", 2),
		event(
			6,
			"narration",
			"gm",
			"A cantoria para. No alto da escada, uma lâmpada se acende sozinha.",
			2,
		),
		whisperTo(
			["p1"],
			event(
				7,
				"narration",
				"gm",
				"Só você percebe: a voz não vinha da escada. Vinha de baixo do assoalho.",
				2,
			),
		),
		stopAtTheDoor,
		answers(
			stopAtTheDoor,
			event(9, "speech", "p2", "Tá. Então ilumina a escada, que eu vou na frente.", 2),
		),
	],
	talk: [
		event(40, "ooc", "p2", "Chego em 5 minutos, fui buscar um café.", null),
		event(41, "ooc", "gm", "Sem pressa. Hoje a gente vai até as 22h.", null),
		event(42, "ooc", "p1", "Já estou com medo desse farol.", null),
	],
	headSeq: 60,
	chapters: {
		revision: 1,
		items: [
			{
				number: 1,
				title: "A carta sem remetente",
				openedAt: T0 - 7 * 86_400_000,
				closedAt: T0 - 7 * 86_400_000 + 9_000_000,
			},
			{ number: 2, title: "Luz na tempestade", openedAt: T0, closedAt: null },
		],
	},
	invite: { code: "K7M3QX", createdAt: T0, expiresAt: Date.now() + 7 * 86_400_000 },
};

const myTables = [1, 2, 3].map((n) => ({
	tableId: n === 1 ? TABLE_ID : TABLE_ID.replace(/^6/, String(n)),
	tableName: `A Sala Escura ${n}`,
	role: n === 1 ? "gm" : "player",
	joinedAt: n,
}));

/** The answer of one address: a body, null for "device unknown" (401), undefined when missing. */
function answer(url, { named = true, seatId = "gm", feed = FEED }) {
	const { story, headSeq, people = seats, talk = conversation } = feed;
	const { tableName = "A Sala Escura", chapters: list = chapters, invite = null } = feed;
	const { readSeq = headSeq, unread = 0 } = feed;
	const cursors = { conversationCursor: readSeq, conversationUnread: unread };
	const room = { mySeatId: seatId, seats: people, chapters: list, headSeq, ...cursors };
	if (url === "/api/devices/me") return named ? { deviceId: "d", displayName: "Bea" } : null;
	if (url === "/api/me/tables") return { tables: myTables, moved: [] };
	if (url.endsWith("/snapshot")) {
		return {
			...room,
			table: { id: TABLE_ID, name: tableName, createdAt: 1 },
			story: { chapterNumber: list.items.at(-1).number, page: page(story) },
			conversation: page(talk),
		};
	}
	if (url.includes("/events?after=")) return { ...room, events: [], scannedThrough: headSeq };
	if (url.endsWith("/ws-ticket")) return { ticket: "x" };
	if (url.endsWith("/invite")) return { invite, lastExpiredAt: null, playerCount: 3 };
	if (url.endsWith("/read-cursor")) return { seq: headSeq };
	return undefined;
}

const MIME = {
	".html": "text/html",
	".js": "text/javascript",
	".css": "text/css",
	".ttf": "font/ttf",
	".woff2": "font/woff2",
	".svg": "image/svg+xml",
};

/**
 * `api.screen` picks the answers; `api.lastAt` tells when the page last asked for something;
 * `api.fonts` logs each request of a font file.
 */
async function serveApp(dist) {
	const api = { screen: SCREENS.welcome, lastAt: 0, missing: new Set(), fonts: [] };
	const server = createServer((request, response) => {
		const url = request.url ?? "/";
		if (url.startsWith("/api/")) {
			api.lastAt = Date.now();
			// A send is never answered: the composer stays as it looks while a message is on its way.
			// The connection is closed with the server.
			if (request.method === "POST" && url.endsWith("/messages")) return;
			const body = answer(url, api.screen);
			if (body === undefined) api.missing.add(`${request.method} ${url}`);
			response.writeHead(body ? 200 : body === null ? 401 : 404, {
				"content-type": "application/json",
			});
			response.end(JSON.stringify(body ?? { error: "unauthorized" }));
			return;
		}
		const path = decodeURIComponent(url.split("?")[0]);
		const file = resolve(dist, `.${path === "/" ? "/index.html" : path}`);
		if (/\.(ttf|woff2)$/.test(path)) api.fonts.push(path);
		try {
			if (!file.startsWith(dist + sep)) throw new Error("outside the build");
			const content = readFileSync(file);
			response.writeHead(200, {
				"content-type": MIME[extname(file)] ?? "application/octet-stream",
			});
			response.end(content);
		} catch {
			response.writeHead(404);
			response.end();
		}
	});
	await new Promise((done, reject) => {
		server.once("error", reject);
		server.listen(0, "127.0.0.1", done);
	});
	return { api, server, base: `http://127.0.0.1:${server.address().port}` };
}

// ---------------------------------------------------------------------------------------------
// The browser, over the DevTools protocol

async function openBrowser() {
	const profile = makeTemporaryDir("profile");
	const browser = start(
		BROWSER,
		[
			"--headless=new",
			"--remote-debugging-port=0",
			`--user-data-dir=${profile}`,
			// A new profile signs in with the Windows account; a private one does not (STATE, 02-08).
			"--inprivate",
			"--disable-extensions",
			"--disable-sync",
			"--no-first-run",
			"--disable-background-networking",
			"about:blank",
		],
		{ stdio: ["ignore", "ignore", "pipe"] },
	);
	const address = await new Promise((done, reject) => {
		let output = "";
		const timer = setTimeout(
			() => reject(new Error(`o navegador não abriu em 20 s (${KASPERSKY_HINT})`)),
			BROWSER_START_TIMEOUT_MS,
		);
		browser.once("error", (error) =>
			reject(new Error(`não consegui abrir ${BROWSER} (${error.message}); use UI_BROWSER`)),
		);
		browser.once("exit", (code) =>
			reject(new Error(`o navegador fechou sozinho (código ${code})`)),
		);
		browser.stderr.setEncoding("utf8");
		browser.stderr.on("data", (chunk) => {
			output += chunk;
			const match = /DevTools listening on (ws:\S+)/.exec(output);
			if (!match) return;
			clearTimeout(timer);
			done(match[1]);
		});
	});

	const socket = new WebSocket(address);
	const pending = new Map();
	const listeners = new Set();
	let lastId = 0;
	await new Promise((done, reject) => {
		socket.onopen = done;
		socket.onerror = () => reject(new Error("não consegui falar com o navegador"));
	});
	socket.onmessage = ({ data }) => {
		const message = JSON.parse(data);
		if (message.id === undefined) for (const listener of listeners) listener(message);
		const call = pending.get(message.id);
		if (!call) return;
		pending.delete(message.id);
		clearTimeout(call.timer);
		if (message.error) call.reject(new Error(`${call.method}: ${message.error.message}`));
		else call.done(message.result);
	};
	const send = (method, params = {}, sessionId = undefined) =>
		new Promise((done, reject) => {
			const id = ++lastId;
			const timer = setTimeout(() => {
				pending.delete(id);
				reject(new Error(`${method} não respondeu em 30 s (${KASPERSKY_HINT})`));
			}, COMMAND_TIMEOUT_MS);
			pending.set(id, { method, done, reject, timer });
			socket.send(JSON.stringify({ id, method, params, sessionId }));
		});

	const { targetId } = await send("Target.createTarget", { url: "about:blank" });
	const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
	const tab = (method, params) => send(method, params, sessionId);
	await tab("Page.enable");
	await tab("Runtime.enable");
	await tab("Emulation.setFocusEmulationEnabled", { enabled: true });
	return {
		tab,
		/** A command to the browser itself (`tab` is for the page), and the events of both. */
		send,
		listeners,
		async evaluate(expression) {
			const { result, exceptionDetails } = await tab("Runtime.evaluate", {
				expression,
				awaitPromise: true,
				returnByValue: true,
			});
			if (exceptionDetails) {
				throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
			}
			return result.value;
		},
		async close() {
			const closed = new Promise((done) => browser.once("exit", done));
			// The browser may leave before it answers.
			send("Browser.close").catch(() => {});
			await Promise.race([closed, sleep(5_000)]);
			for (const call of pending.values()) clearTimeout(call.timer);
			socket.close();
		},
	};
}

// ---------------------------------------------------------------------------------------------
// Code that runs in the page (strings: this file only knows Node's globals)

/** Before the app: a clean storage with a device, no text caret, and a room that always answers. */
const beforeApp = (ornamentsOff, online = ["gm", "p1"]) => `
	localStorage.clear();
	localStorage.setItem("rpg.deviceToken@" + location.host, "t");
	${ornamentsOff ? 'localStorage.setItem("rpg.ornaments", "off");' : ""}
	document.addEventListener("DOMContentLoaded", () => {
		const style = document.createElement("style");
		style.textContent = "* { caret-color: transparent !important; }";
		document.head.append(style);
	});
	window.WebSocket = class extends EventTarget {
		static CONNECTING = 0; static OPEN = 1; static CLOSING = 2; static CLOSED = 3;
		CONNECTING = 0; OPEN = 1; CLOSING = 2; CLOSED = 3;
		readyState = 0; binaryType = "blob";
		constructor(url) {
			super();
			this.url = url;
			setTimeout(() => {
				this.readyState = 1;
				this.emit(new Event("open"));
				// PROTOCOL_VERSION of packages/core/src/protocol.ts: the app ignores a frame of another one.
				this.say(JSON.stringify({ v: 3, type: "presence", online: ${JSON.stringify(online)} }));
			}, 20);
		}
		emit(event) { this["on" + event.type]?.(event); this.dispatchEvent(event); }
		say(data) { this.emit(new MessageEvent("message", { data })); }
		send(data) { if (data === "ping") setTimeout(() => this.say("pong"), 5); }
		close() { this.readyState = 3; }
	};`;

/** The page of this visit is drawn, with nothing left to load. */
const isReady = (visit, name) => `
	document.readyState === "complete" && location.search === "?visit=${visit}" &&
	!!document.querySelector("main") && !document.querySelector('[data-slot="skeleton"]') &&
	(${!name.startsWith("table-")} || (!!document.querySelector("article") &&
		![...document.querySelectorAll("textarea")].some((box) => box.placeholder.startsWith("Conectando"))))`;

/** { key: [x, y, width, height] } of what has a size; a repeated key gets #1, #2... */
const MEASURE = `(() => {
	const rects = {};
	const add = (key, element) => {
		const { x, y, width, height } = element.getBoundingClientRect();
		if (width === 0 && height === 0) return;
		let unique = key;
		for (let i = 1; unique in rects; i++) unique = key + "#" + i;
		rects[unique] = [x, y, width, height];
	};
	const text = (element) => element?.textContent ?? "";
	const nameOf = (element) =>
		(element.getAttribute("aria-label") ||
			text(document.getElementById(element.getAttribute("aria-labelledby"))) ||
			[...(element.labels ?? [])].map(text).join(" ") ||
			text(element) || element.placeholder || "").replace(/\\s+/g, " ").trim();
	for (const selector of ["header", "h1", "main", "[role=log]", "footer", "aside", "[role=tablist]",
		"[data-slot=card]", "form"]) {
		for (const element of document.querySelectorAll(selector)) add(selector, element);
	}
	for (const element of document.querySelectorAll("button, a, input, textarea, [role=tab]")) {
		if (!element.closest("[role=log]")) add(element.tagName.toLowerCase() + ":" + nameOf(element), element);
	}
	return rects;
})()`;

/** The control the keyboard is on, with the outline it draws. */
const FOCUSED_OUTLINE = `(() => {
	const element = document.activeElement;
	const { outlineStyle, outlineWidth } = getComputedStyle(element);
	const label = element.getAttribute("aria-label") || element.textContent;
	return { name: element.tagName.toLowerCase() + ":" + label.trim(), style: outlineStyle, width: outlineWidth };
})()`;

/** What moves in an ornament. The shooting star and the smoke exist only while they move. */
const MOVING = ".stars .star, .flame, .window-light, .puff, .meteor";

/** The ornaments on the page: what should move, the animations there are, and what only moves. */
const ORNAMENTS_MOTION = `(() => {
	const isOrnament = (element) => !!element?.closest(".ornament");
	const drawn = (selector) => [...document.querySelectorAll(selector)]
		.filter((element) => isOrnament(element) && element.checkVisibility());
	const animations = document.getAnimations().filter(({ effect }) => isOrnament(effect?.target));
	const animated = new Set(animations.map(({ effect }) => effect.target));
	return {
		attribute: document.documentElement.getAttribute("data-motion"),
		drawn: document.querySelectorAll(".ornament").length,
		moving: drawn("${MOVING}").length,
		still: drawn("${MOVING}").filter((element) => !animated.has(element))
			.map((element) => element.getAttribute("class")),
		states: animations.map(({ playState }) => playState),
		times: animations.map(({ currentTime }) => currentTime),
		opacities: drawn(".puff, .meteor").map((element) => getComputedStyle(element).opacity),
	};
})()`;

/** The page is told that it was hidden or shown: the app's own listener does the rest. */
const setHidden = (hidden) => `(() => {
	Object.defineProperty(document, "visibilityState", {
		configurable: true,
		get: () => "${hidden ? "hidden" : "visible"}",
	});
	document.dispatchEvent(new Event("visibilitychange"));
})()`;

/** Where the feed is and how far it scrolled. */
const FEED_BOX = `(() => {
	const messages = document.querySelectorAll("main article");
	let box = messages[0];
	while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
	const { x, y, width, height } = box.getBoundingClientRect();
	return { messages: messages.length, top: box.scrollTop, max: box.scrollHeight - box.clientHeight,
		x: x + width / 2, y: y + height / 2 };
})()`;

/**
 * `wait` ms before each measure: the feed at its end, and the shooting star about to pass (it shows
 * for one second in 26, after 24.96 s, so a short measure would miss it most of the times).
 */
const beforeMeasure = (wait) => `(() => {
	let box = document.querySelector("main article");
	while (!/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
	box.scrollTop = box.scrollHeight;
	for (const animation of document.getAnimations()) {
		if (animation.effect.target.matches(".meteor")) animation.currentTime = ${24_800 - wait};
	}
})()`;

/** The rate the browser draws at, which is the monitor's: frames in one second. */
const FRAME_RATE = `new Promise((done) => {
	let count = 0;
	let start;
	const tick = (now) => {
		start ??= now;
		if (now - start >= 1000) done(Math.round((count * 1000) / (now - start)));
		else { count++; requestAnimationFrame(tick); }
	};
	requestAnimationFrame(tick);
})`;

const FONTS_AND_FRAME = `document.fonts.ready.then(() =>
	new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))))`;

/** The letters of pt-BR and the marks the app writes (UI-SPEC "Typography"). */
const LETTERS = "áãâàéêíóõôúçÁÃÇ“”…·";
/** Not in the Quicksand: the one visible text that has it falls to the Windows font. */
const OUTSIDE = "⋯";

/** A line of text in the body font, with an id the DevTools protocol can ask about. */
const writeSample = (id, text) => `(() => {
	const sample = document.createElement("p");
	sample.id = "${id}";
	sample.textContent = "${text}";
	document.body.append(sample);
	sample.getBoundingClientRect();
})()`;

/** The first visible element of `selector` whose text starts with `text`, as an expression. */
const find = (selector, text = "") =>
	`[...document.querySelectorAll(${JSON.stringify(selector)})].find((element) =>
		element.checkVisibility() &&
		element.textContent.replace(/\\s+/g, " ").trim().startsWith(${JSON.stringify(text)}))`;

/**
 * The label inside its box: the pill, when the tab draws one, and the control otherwise. Answers
 * the two widths and everything that is wrong around it.
 */
const fitOf = ({ target, text, within, badge }) => `(() => {
	const element = ${find(target, text)};
	const container = element.closest(${JSON.stringify(within)});
	const box = element.getBoundingClientRect();
	const range = document.createRange();
	range.selectNodeContents(element);
	const content = range.getBoundingClientRect();
	const pill = element.matches('[role="tab"][data-state="active"]')
		? parseFloat(getComputedStyle(element, "::after").width)
		: undefined;
	const width = pill ?? box.width;
	const problems = [];
	const inside = (inner, outer) => inner.left >= outer.left - 0.5 && inner.right <= outer.right + 0.5 &&
		inner.top >= outer.top - 0.5 && inner.bottom <= outer.bottom + 0.5;
	const screen = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
	if (content.width > width + 0.5) problems.push("o conteúdo é mais largo que a caixa");
	if (element.scrollWidth > element.clientWidth + 1) problems.push("o conteúdo está cortado");
	if (!inside(box, screen)) problems.push("a caixa sai da janela");
	if (!inside(box, element.parentElement.getBoundingClientRect())) problems.push("a caixa sai do pai");
	const badge = ${JSON.stringify(badge ?? "")};
	if (!element.textContent.includes(badge)) problems.push("sem o contador " + badge);
	for (const other of container.querySelectorAll("button, a, input, textarea, [role=tab]")) {
		if (other === element || !other.checkVisibility()) continue;
		const rect = other.getBoundingClientRect();
		const name = other.getAttribute("aria-label") || other.textContent.trim() || other.tagName;
		if (!inside(rect, screen) || !inside(rect, container.getBoundingClientRect())) {
			problems.push("o vizinho " + name + " sai do lugar");
		}
		if (Math.min(rect.right, box.right) - Math.max(rect.left, box.left) > 0.5 &&
			Math.min(rect.bottom, box.bottom) - Math.max(rect.top, box.top) > 0.5) {
			problems.push("encosta no vizinho " + name);
		}
	}
	if (document.documentElement.scrollWidth > innerWidth) problems.push("a página ganhou rolagem lateral");
	return { content: Math.round(content.width * 10) / 10, box: Math.round(width * 10) / 10, problems };
})()`;

const OPEN_PARTICIPANTS = [['header button[aria-label^="Participantes"]']];
const COLUMN = '[data-slot="sheet-content"]';

/** The labels the UI-SPEC names (backstop "Rótulos com a Quicksand"), and how to reach each. */
const LABELS = [
	{ screen: "welcome", text: "Entrar com código", target: "main a, main button", within: "main" },
	{ screen: "table-gm", text: "Enviar", target: "footer button", within: "footer" },
	{
		screen: "table-gm",
		clicks: OPEN_PARTICIPANTS,
		text: "Conversa (OOC)",
		badge: "9+",
		target: '[role="tab"]',
		within: COLUMN,
	},
	{
		screen: "table-gm",
		clicks: OPEN_PARTICIPANTS,
		text: "Participantes · 7",
		target: '[role="tab"]',
		within: COLUMN,
	},
	{
		screen: "table-gm",
		clicks: [["button:has(.lucide-book-open)"], ["nav button", "Abrir Sessão 2"]],
		text: "Encerrar e abrir a Sessão 2",
		target: '[role="dialog"] button',
		within: '[role="dialog"]',
	},
];

// ---------------------------------------------------------------------------------------------
// One screen at one size

/** A preload without `crossorigin` makes the browser download the font a second time. */
function checkFontRequests(requests) {
	if (requests.length === 0 || new Set(requests).size !== requests.length) {
		throw new Error(`a fonte devia ser pedida uma vez: ${requests.join(", ") || "não foi pedida"}`);
	}
	ok(`fonte pedida uma vez: ${requests.join(", ")}`);
}

/** Runs `work` with the app built, served and a browser open, and undoes everything at the end. */
async function withApp(work) {
	const dist = await buildApp();
	const { api, server, base } = await serveApp(dist);
	const browser = await openBrowser();
	let visit = 0;
	let script = null;

	/** Opens a screen from zero and waits until it stops changing; answers its measures. */
	async function open(name, [width, height], options = {}) {
		const { off = false, reduced = false, scheme = "dark", feed = FEED } = options;
		const { tab, evaluate } = browser;
		if (script) await tab("Page.removeScriptToEvaluateOnNewDocument", { identifier: script });
		const added = await tab("Page.addScriptToEvaluateOnNewDocument", {
			source: beforeApp(off, feed.online),
		});
		script = added.identifier;
		await tab("Emulation.setDeviceMetricsOverride", {
			width,
			height,
			deviceScaleFactor: 1,
			mobile: Math.min(width, height) < 600,
		});
		await tab("Emulation.setEmulatedMedia", {
			features: [
				{ name: "prefers-reduced-motion", value: reduced ? "reduce" : "no-preference" },
				{ name: "prefers-color-scheme", value: scheme },
			],
		});
		api.screen = { ...SCREENS[name], feed };
		// The address changes on every visit: with the same one, only the hash would navigate.
		await tab("Page.navigate", { url: `${base}/?visit=${++visit}${SCREENS[name].hash}` });

		const deadline = Date.now() + SETTLE_TIMEOUT_MS;
		let last = "";
		let same = 0;
		while (Date.now() < deadline) {
			await sleep(50);
			// The page may be changing under the question.
			const ready = await evaluate(isReady(visit, name)).catch(() => false);
			if (!ready) continue;
			await evaluate(FONTS_AND_FRAME);
			const rects = await evaluate(MEASURE);
			const now = JSON.stringify(rects);
			same = now === last && Date.now() - api.lastAt > 150 ? same + 1 : 0;
			last = now;
			if (same < 2) continue;
			// Only the first visit of the fresh profile: after it the browser may keep the file.
			if (visit === 1) checkFontRequests(api.fonts);
			return rects;
		}
		throw new Error(`${width} ${name}: a tela não parou de mudar em ${SETTLE_TIMEOUT_MS / 1000} s`);
	}

	async function photo() {
		const { data } = await browser.tab("Page.captureScreenshot", { format: "png" });
		return Buffer.from(data, "base64");
	}

	/** A real key, so the browser treats it as the person's. Answers with the outline drawn. */
	async function press(key, code, windowsVirtualKeyCode, modifiers = 0) {
		for (const type of ["keyDown", "keyUp"]) {
			await browser.tab("Input.dispatchKeyEvent", {
				type,
				key,
				code,
				windowsVirtualKeyCode,
				modifiers: type === "keyDown" ? modifiers : 0,
			});
		}
		return browser.evaluate(FOCUSED_OUTLINE);
	}

	const focusNext = () => press("Tab", "Tab", 9);

	/** A real click in the middle of the first element of the selector. */
	async function click(selector) {
		const point = await browser.evaluate(`(() => {
			const { x, y, width, height } = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
			return { x: x + width / 2, y: y + height / 2 };
		})()`);
		for (const type of ["mousePressed", "mouseReleased"]) {
			await browser.tab("Input.dispatchMouseEvent", {
				type,
				...point,
				button: "left",
				clickCount: 1,
			});
		}
	}

	try {
		const code = await work({ open, photo, focusNext, press, click, browser });
		if (api.missing.size > 0) {
			return fail(`o app pediu endereços sem resposta aqui: ${[...api.missing].join(", ")}`);
		}
		return code;
	} finally {
		await browser.close();
		server.closeAllConnections();
		server.close();
	}
}

function* cases(names = Object.keys(SCREENS), sizes = SIZES) {
	for (const size of sizes)
		for (const name of names) yield { name, size, id: `${size[0]} ${name}` };
}

const round = (rects) =>
	Object.fromEntries(
		Object.entries(rects).map(([key, rect]) => [key, rect.map((n) => Math.round(n * 10) / 10)]),
	);

async function measureAll({ open }) {
	const result = {};
	for (const { name, size, id } of cases()) result[id] = round(await open(name, size));
	return result;
}

// ---------------------------------------------------------------------------------------------
// Comparing

const isControl = (key) => /^[a-z]+:/.test(key);
const near = (a, b) => Math.abs(a - b) <= TOLERANCE_PX;
const show = (rect) => `[${rect.join(", ")}]`;

/** Where the UI-SPEC lets this key be: where it was, and where each exception takes it. */
function allowedRects(name, width, key, [x, y, w, h]) {
	const moves = EXCEPTIONS.flatMap(({ moves }) => moves).filter(
		(move) =>
			move.screen === name &&
			move.key.test(key) &&
			(move.below === undefined || width < move.below) &&
			(move.from === undefined || width >= move.from) &&
			(move.at === undefined || move.at.includes(width)),
	);
	return [
		[x, y, w, h],
		...moves.map(({ dx = 0, dy = 0, dw = 0, dh = 0 }) => [x + dx, y + dy, w + dw, h + dh]),
	];
}

/** Compares one case; `moved` fails the check and `textWidth` does not. */
function compareCase(name, width, before, now) {
	const moved = [];
	const textWidth = [];
	const seen = new Set();
	const renamed = Object.assign({}, ...EXCEPTIONS.map((exception) => exception.renamed));
	const mayAppear = new Set(EXCEPTIONS.flatMap((exception) => exception.mayAppear));

	for (const [key, rect] of Object.entries(before)) {
		const nowKey = key in now ? key : renamed[key];
		const current = now[nowKey];
		if (!current) {
			moved.push(`${key} sumiu`);
			continue;
		}
		seen.add(nowKey);
		const allowed = allowedRects(name, width, key, rect);
		if (allowed.some((option) => option.every((value, i) => near(value, current[i])))) continue;
		const line = `${key} era ${show(rect)}, agora ${show(current)}`;
		const sameRow = near(rect[1], current[1]) && near(rect[3], current[3]);
		(isControl(key) && sameRow ? textWidth : moved).push(line);
	}
	const appeared = Object.keys(now).filter((key) => !seen.has(key));
	for (const key of appeared) if (!mayAppear.has(key)) moved.push(`${key} apareceu`);
	return { moved, textWidth, accepted: appeared.filter((key) => mayAppear.has(key)) };
}

// ---------------------------------------------------------------------------------------------
// Modes

/** Which fonts drew this text, as the browser itself tells. */
async function fontsOf(browser, id, text) {
	await browser.evaluate(writeSample(id, text));
	await browser.evaluate(FONTS_AND_FRAME);
	const { root } = await browser.tab("DOM.getDocument");
	const { nodeId } = await browser.tab("DOM.querySelector", {
		nodeId: root.nodeId,
		selector: `#${id}`,
	});
	const { fonts } = await browser.tab("CSS.getPlatformFontsForNode", { nodeId });
	return fonts;
}

/** Waits for what the expression looks for, and for the frame that draws it. */
async function until(browser, expression, what) {
	const deadline = Date.now() + SETTLE_TIMEOUT_MS;
	while (Date.now() < deadline) {
		if (await browser.evaluate(`!!(${expression})`)) {
			await browser.evaluate(FONTS_AND_FRAME);
			return;
		}
		await sleep(50);
	}
	throw new Error(`não apareceu: ${what}`);
}

async function runText({ out }) {
	const dir = out && resolve(out);
	if (dir) mkdirSync(dir, { recursive: true });
	return withApp(async ({ open, photo, browser }) => {
		const problems = [];
		await browser.tab("DOM.enable");
		await browser.tab("CSS.enable");

		await open("welcome", SIZES[0], { reduced: true });
		const names = (fonts) => fonts.map(({ familyName }) => familyName).join(", ");
		const drawn = await fontsOf(browser, "letters", LETTERS);
		const fromFile = (font) => font.isCustomFont && font.familyName.startsWith("Quicksand");
		if (drawn.length === 0 || !drawn.every(fromFile)) {
			problems.push(`as letras ${LETTERS} saem em: ${names(drawn)}`);
		} else {
			ok(`as ${[...LETTERS].length} letras e sinais saem só na ${names(drawn)}, do arquivo`);
		}
		const outside = await fontsOf(browser, "outside", OUTSIDE);
		console.log(
			`informação: ${OUTSIDE} (aviso "sem jogadores" do mestre) sai na ${names(outside)}`,
		);

		for (const [index, label] of LABELS.entries()) {
			await open(label.screen, SIZES[0], { reduced: true, feed: CROWDED_FEED });
			for (const [selector, text] of label.clicks ?? []) {
				await until(browser, find(selector, text), text ?? selector);
				await browser.evaluate(`${find(selector, text)}.click()`);
			}
			await until(browser, find(label.target, label.text), label.text);
			const fit = await browser.evaluate(fitOf(label));
			if (dir) writeFileSync(join(dir, `label-${index + 1}-${label.screen}.png`), await photo());
			console.log(`"${label.text}": conteúdo ${fit.content}px, caixa ${fit.box}px`);
			for (const problem of fit.problems) {
				problems.push(
					`"${label.text}": ${problem} (conteúdo ${fit.content}px, caixa ${fit.box}px)`,
				);
			}
		}

		if (problems.length === 0) {
			ok(`os ${LABELS.length} rótulos cabem em ${SIZES[0][0]}px`);
			return 0;
		}
		for (const line of problems) console.log(`  ${line}`);
		return fail("um texto não está na Quicksand ou um rótulo não cabe");
	});
}

// ---------------------------------------------------------------------------------------------
// Mode `phone`: what only a browser can tell about a touch area, jsdom has no layout

const PHONE = SIZES[0];
const MOUSE_SIZES = [SIZES[0], [1280, 800]];
const DRAWN_PX = 36;
/** The story composer inside a 360px window that still has the rail (UI-SPEC "Medição e prints"). */
const COMPOSER_WIDTH_PX = 272;

const SEND = 'footer button[type="submit"]';
const ADD = 'footer button[aria-label="Adicionar ação ou fala"]';
const TO = 'footer button[aria-label^="Para quem vai a mensagem"]';
const BACK = 'footer button[aria-label="Voltar para Todos"]';
const STORY_BOX = "#story-composer";
const TALK_BOX = "#conversation-composer";
const TALK_FORM = '[data-slot="sheet-content"] form';

const at = (selector) => `document.querySelector(${JSON.stringify(selector)})`;

const rectOf = (selector) => `(() => {
	const { x, y, width, height, top, bottom } = ${at(selector)}.getBoundingClientRect();
	const round = (n) => Math.round(n * 10) / 10;
	return { x: round(x), y: round(y), width: round(width), height: round(height),
		top: round(top), bottom: round(bottom) };
})()`;

/** How a control is told apart in a message of this script. */
const NAME_OF = `(element) => element
	? element.tagName.toLowerCase() + " " + (element.getAttribute("aria-label") || element.textContent.trim().slice(0, 40))
	: "nada"`;

/**
 * What answers a touch 3.5px past each of these sides of a drawing: still inside the 4px around it.
 * Lists the sides where it is something else.
 */
const touchAround = (selector, sides) => `(() => {
	const target = ${at(selector)};
	const box = target.getBoundingClientRect();
	const x = box.left + box.width / 2;
	const y = box.top + box.height / 2;
	const points = { cima: [x, box.top - 3.5], baixo: [x, box.bottom + 3.5],
		esquerda: [box.left - 3.5, y], direita: [box.right + 3.5, y] };
	const nameOf = ${NAME_OF};
	return ${JSON.stringify(sides)}.flatMap((side) => {
		const hit = document.elementFromPoint(...points[side]);
		const control = hit?.closest("button, a, input, textarea, [role=tab]") ?? hit;
		return control === target ? [] : [side + " responde " + nameOf(control)];
	});
})()`;

/** No button's area lies over the drawing of another one: 1px inside each side it answers itself. */
const COVERED = `(() => {
	const nameOf = ${NAME_OF};
	const problems = [];
	for (const button of document.querySelectorAll('[data-slot="button"]')) {
		const box = button.getBoundingClientRect();
		if (!box.width || button.disabled || !button.checkVisibility()) continue;
		const x = box.left + box.width / 2;
		const y = box.top + box.height / 2;
		// Off the screen, under an open layer or hidden until hovered: not what this looks for.
		if (!button.contains(document.elementFromPoint(x, y))) continue;
		for (const point of [[x, box.top + 1], [x, box.bottom - 1], [box.left + 1, y], [box.right - 1, y]]) {
			const other = document.elementFromPoint(...point)?.closest("button, a");
			if (other && other !== button) problems.push(nameOf(other) + " cobre " + nameOf(button));
		}
	}
	return [...new Set(problems)];
})()`;

/** The counter, "+" and "Enviar" of the story, and how much wider than its place anything is. */
const ACTIONS = `(() => {
	const counter = [...document.querySelectorAll("footer form p")]
		.find((element) => element.textContent.includes("/ 8.000"));
	const box = (element) => element?.getBoundingClientRect().toJSON();
	const form = document.querySelector("footer form");
	const blocks = form.querySelector('[role="group"]');
	return {
		counter: box(counter),
		text: counter?.textContent,
		add: box(${at(ADD)}),
		send: box(${at(SEND)}),
		width: form.getBoundingClientRect().width,
		sideways: {
			page: document.documentElement.scrollWidth - innerWidth,
			footer: form.closest("footer").scrollWidth - form.closest("footer").clientWidth,
			blocks: blocks ? blocks.scrollWidth - blocks.clientWidth : 0,
		},
	};
})()`;

/** Every transition and entrance is over; the ornaments and the dots, which repeat, do not count. */
const SETTLED = `document.getAnimations().every((animation) =>
	animation.effect.getComputedTiming().iterations === Infinity || animation.playState === "finished")`;

const DOTS = (selector) => `(() => {
	const button = ${at(selector)};
	const dots = button.querySelector('[data-slot="loading-dots"]');
	const outer = button.getBoundingClientRect();
	const inner = dots?.getBoundingClientRect();
	return inner && {
		width: inner.width,
		height: inner.height,
		dx: inner.x + inner.width / 2 - (outer.x + outer.width / 2),
		dy: inner.y + inner.height / 2 - (outer.y + outer.height / 2),
		moving: document.getAnimations().filter(({ effect }) => dots.contains(effect.target)).length,
		opacity: getComputedStyle(button).opacity,
		name: button.getAttribute("aria-label"),
	};
})()`;

/** The quote of the one answer of a list, the column it is in and whether it got the ellipsis. */
const QUOTE = (list) => `(() => {
	const log = ${at(list)};
	const button = log.querySelector('button[aria-label^="Em resposta a"]');
	const excerpt = button.querySelector(".truncate");
	const box = (element) => element.getBoundingClientRect().toJSON();
	return {
		quote: box(button),
		column: box(button.parentElement.parentElement),
		cut: excerpt.scrollWidth > excerpt.clientWidth &&
			getComputedStyle(excerpt).textOverflow === "ellipsis",
		sideways: [document.documentElement.scrollWidth - innerWidth, log.scrollWidth - log.clientWidth],
	};
})()`;

/** The band "Respondendo a" of a composer, its X and how much wider than its place anything is. */
const BAND = (composer) => `(() => {
	const form = ${at(composer)};
	const close = form.querySelector('button[aria-label="Cancelar resposta"]');
	const band = close.parentElement;
	const line = band.querySelector("p");
	const box = (element) => element.getBoundingClientRect().toJSON();
	const rect = close.getBoundingClientRect();
	const over = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
	// What a finger can drag sideways. The touch area of the X goes 4px past the composer, which
	// counts in its scrollWidth but scrolls nothing, so each box around it is asked to move.
	const scrolls = [];
	for (let around = form; around; around = around.parentElement) {
		const before = around.scrollLeft;
		around.scrollLeft = before + 20;
		if (around.scrollLeft !== before) scrolls.push(around.tagName.toLowerCase());
		around.scrollLeft = before;
	}
	return {
		band: box(band),
		form: box(form),
		lines: line.getBoundingClientRect().height / parseFloat(getComputedStyle(line).lineHeight),
		cut: line.scrollWidth > line.clientWidth && getComputedStyle(line).textOverflow === "ellipsis",
		close: box(close),
		hit: over?.closest("button") === close,
		window: [innerWidth, innerHeight],
		page: document.documentElement.scrollWidth - innerWidth,
		scrolls,
	};
})()`;

/** A Conversa of my own messages down to the box of the Sheet: a menu of three has no room below. */
const TALK_FEED = {
	story: FEED.story,
	headSeq: 70,
	talk: Array.from({ length: 12 }, (_, i) =>
		event(50 + i, "ooc", "p1", "Alguém quer pizza?", null),
	),
};
const STORY_LOG = 'main [role="log"]';
const TALK_LOG = '[data-slot="sheet-content"] [role="log"]';
/** The first message wholly inside a list, or the last one, with the box it has. */
const MESSAGE = (list, which) => `(() => {
	const log = ${at(list)};
	const all = [...log.querySelectorAll("article")];
	const top = log.getBoundingClientRect().top;
	const article =
		${JSON.stringify(which)} === "last"
			? all.at(-1)
			: all.find((each) => each.getBoundingClientRect().top >= top);
	const { x, y, width, height } = article.getBoundingClientRect();
	return { x, y, width, height, text: article.textContent };
})()`;
const HELD = `(() => {
	const box = (element) => {
		const { x, y, width, height } = element.getBoundingClientRect();
		return { x, y, width, height };
	};
	const menu = document.querySelector('[role="menu"]');
	const copy = document.querySelector('[data-slot="message-copy"]');
	const background = document.querySelector('[data-slot="message-backdrop"]');
	return {
		menu: box(menu),
		items: [...menu.querySelectorAll('[role="menuitem"]')].map((item) => item.offsetHeight),
		copy: box(copy),
		text: copy.textContent,
		background: box(background),
		blur: getComputedStyle(background).backdropFilter,
		window: [innerWidth, innerHeight],
	};
})()`;

async function runPhone({ out }) {
	const dir = out && resolve(out);
	if (dir) mkdirSync(dir, { recursive: true });
	return withApp(async ({ open, photo, press, click, browser }) => {
		const { evaluate, tab } = browser;
		let failures = 0;
		const check = (condition, what, detail) => {
			if (condition) return ok(what);
			failures++;
			fail(`${what}${detail === undefined ? "" : ` (${JSON.stringify(detail)})`}`);
		};
		const settle = () => until(browser, SETTLED, "a tela parada");
		const save = async (name) => {
			if (dir) writeFileSync(join(dir, `phone-${name}.png`), await photo());
		};
		const touch = (enabled) =>
			tab("Emulation.setTouchEmulationEnabled", {
				enabled,
				...(enabled && { maxTouchPoints: 5 }),
			});
		/** Replaces what a box has, as typing would. */
		const write = async (selector, text) => {
			await evaluate(`(() => { const box = ${at(selector)}; box.focus(); box.select(); })()`);
			await tab("Input.insertText", { text });
			await settle();
		};
		const tap = async (selector) => {
			await evaluate(`${at(selector)}.click()`);
			await settle();
		};
		/** A whisper to the first person of the list, so the X of "Para:" exists. */
		const whisper = async () => {
			await tap(TO);
			const first = '[data-slot="popover-content"] [role="checkbox"]';
			await until(browser, at(first), "a lista do Para:");
			await tap(first);
			await press("Escape", "Escape", 27);
			// The focus returns to "Para:" with its tip open, which would cover what is measured.
			await evaluate(`${at(STORY_BOX)}.focus()`);
			await until(browser, `!${at('[data-slot="tooltip-content"]')}`, "a dica fechada");
		};
		const size = async (selector, what, square) => {
			const rect = await evaluate(rectOf(selector));
			const fits = rect.height === DRAWN_PX && (!square || rect.width === DRAWN_PX);
			check(fits, `${what} mede ${DRAWN_PX}px de desenho`, rect);
		};
		const around = async (selector, what, sides) => {
			const problems = await evaluate(touchAround(selector, sides));
			check(problems.length === 0, `toque 4px fora de ${what} age nele`, problems);
		};
		const uncovered = async (where) => {
			const problems = await evaluate(COVERED);
			check(problems.length === 0, `${where}: a área de um botão não cobre outro`, problems);
		};
		/** Sends from a box whose answer never comes, and compares the button before and during. */
		const sending = async (box, button, what) => {
			const before = await evaluate(rectOf(button));
			await evaluate(`${at(box)}.focus()`);
			await press("Enter", "Enter", 13);
			await until(browser, at(`${button}[aria-busy="true"]`), `${what} esperando`);
			await settle();
			const during = await evaluate(rectOf(button));
			check(
				before.width === during.width && before.height === during.height,
				`${what} mede o mesmo antes e durante o envio (${before.width} × ${before.height}px)`,
				{ before, during },
			);
			const dots = await evaluate(DOTS(button));
			check(
				dots?.width === 24 &&
					dots.height === 16 &&
					Math.abs(dots.dx) <= 0.5 &&
					Math.abs(dots.dy) <= 0.5 &&
					dots.moving === 3 &&
					dots.opacity === "1" &&
					dots.name === "Enviando…",
				`${what} mostra três pontinhos de 24 × 16 no meio, andando, sem ficar apagado`,
				dots,
			);
		};

		await touch(true);
		for (const screen of ["table-player", "table-gm"]) {
			const where = `${screen} ${PHONE[0]} no toque`;
			const player = screen === "table-player";
			await open(screen, PHONE);
			const coarse = await evaluate('matchMedia("(pointer: coarse)").matches');
			check(coarse, `${where}: o navegador se diz de dedo (pointer: coarse)`);
			if (!coarse) return fail("sem a emulação de toque as áreas não podem ser conferidas");

			await write(STORY_BOX, "Encosto a mão na porta.");
			await whisper();
			await size(SEND, `${where}: "Enviar"`);
			await size(TO, `${where}: "Para:"`);
			await size(BACK, `${where}: o X de "Para:"`, true);
			await around(SEND, `"Enviar" (${screen})`, ["cima", "baixo"]);
			await around(TO, `"Para:" (${screen})`, ["cima", "baixo"]);
			await around(BACK, `o X de "Para:" (${screen})`, ["cima", "baixo", "esquerda", "direita"]);
			if (player) {
				await size(ADD, `${where}: "+"`, true);
				await around(ADD, '"+"', ["cima", "baixo", "esquerda", "direita"]);
			}
			await uncovered(where);
			await save(`${screen}-touch`);

			const width = (await evaluate(ACTIONS)).width;
			check(
				width === COMPOSER_WIDTH_PX,
				`${where}: o compositor tem ${COMPOSER_WIDTH_PX}px`,
				width,
			);

			const middle = (rect) => rect.y + rect.height / 2;
			await write(STORY_BOX, "a".repeat(6500));
			let line = await evaluate(ACTIONS);
			const together = [line.counter, ...(player ? [line.add] : [])];
			check(
				line.text?.startsWith("6.500") &&
					together.every((rect) => Math.abs(middle(rect) - middle(line.send)) <= 1),
				`${where}: ${player ? '"+", contador' : "contador"} e "Enviar" numa linha com 6.500 caracteres`,
				line,
			);
			check(
				Object.values(line.sideways).every((extra) => extra <= 0),
				`${where}: sem rolagem lateral com o contador`,
				line.sideways,
			);
			await save(`${screen}-6500`);

			await write(STORY_BOX, "a".repeat(8100));
			line = await evaluate(ACTIONS);
			check(
				line.text?.startsWith("8.100") &&
					(line.counter.top >= line.send.bottom || line.counter.bottom <= line.send.top),
				`${where}: acima de 8.000 o contador fica numa linha própria`,
				line,
			);
			check(
				Object.values(line.sideways).every((extra) => extra <= 0),
				`${where}: sem rolagem lateral acima do limite`,
				line.sideways,
			);
			await save(`${screen}-8100`);

			await write(STORY_BOX, "Encosto a mão na porta.");
			if (player) {
				for (const text of ["Tem alguém aí?", "Sem resposta, empurro."]) {
					// A real click: the menu opens on the press, which `click()` does not send.
					await click(ADD);
					await until(browser, at('[role="menuitem"]'), 'o menu do "+"');
					await tap('[role="menuitem"]');
					await until(browser, 'document.activeElement.matches("textarea")', "a caixa nova");
					// The menu leaves with an animation, and a press during it would only close it.
					await until(browser, '!document.querySelector("[role=menu]")', 'o menu do "+" fechado');
					await tab("Input.insertText", { text });
					await settle();
				}
				line = await evaluate(ACTIONS);
				check(
					(await evaluate('document.querySelectorAll("footer textarea").length')) === 3 &&
						Object.values(line.sideways).every((extra) => extra <= 0),
					`${where}: sem rolagem lateral com três blocos, nem na área deles`,
					line.sideways,
				);
				await uncovered(`${where}, três blocos`);
				await save(`${screen}-blocks`);
			}

			await sending(STORY_BOX, SEND, `${where}: "Enviar" da história`);
			await save(`${screen}-sending`);

			if (player) {
				await tap('header button[aria-label^="Conversa"]');
				await until(browser, `${at(TALK_BOX)} && !${at(TALK_BOX)}.disabled`, "a caixa da Conversa");
				const talkSend = `${TALK_FORM} button[type="submit"]`;
				await write(TALK_BOX, "Alguém quer pizza?");
				await size(talkSend, `${where}: o enviar da Conversa`, true);
				await around(talkSend, "enviar da Conversa", ["cima", "baixo", "esquerda", "direita"]);
				await uncovered(`${where}, Conversa`);
				await sending(TALK_BOX, talkSend, `${where}: o enviar da Conversa`);
				await save(`${screen}-conversation-sending`);
			}
		}

		// UI-SPEC backstop "Citação e faixa com nome de 32 caracteres": with the rail, 232px for the
		// text of a message of the story. The Conversa has the 320px of its drawer less 16px each
		// side and the 1px frame of its left edge, 287px (the UI-SPEC says 288, without the frame).
		const QUOTED_LISTS = [
			["a história", STORY_LOG, "footer form", 232],
			["a Conversa", TALK_LOG, TALK_FORM, 287],
		];
		const none = (extra) => extra <= 0;
		for (const screen of ["table-player", "table-gm"]) {
			await open(screen, PHONE, { feed: LONG_QUOTE_FEED });
			for (const [what, list, composer, columnPx] of QUOTED_LISTS) {
				const talk = list === TALK_LOG;
				const where = `${screen} ${PHONE[0]}, ${what}, nome de 32 e trecho sem espaço`;
				if (talk) await tap('header button[aria-label^="Conversa"]');
				await until(browser, at(`${list} button[aria-label^="Em resposta a"]`), "a citação");
				await settle();
				const quoted = await evaluate(QUOTE(list));
				check(
					quoted.quote.height === 32 &&
						quoted.quote.left >= quoted.column.left - 0.5 &&
						quoted.quote.right <= quoted.column.right + 0.5 &&
						quoted.cut,
					`${where}: citação numa linha de 32px, com reticências, dentro da coluna`,
					quoted,
				);
				check(
					Math.abs(quoted.column.width - columnPx) <= 0.5,
					`${where}: a mensagem tem ${columnPx}px`,
					quoted.column.width,
				);
				check(
					quoted.sideways.every(none),
					`${where}: a lista sem rolagem lateral`,
					quoted.sideways,
				);

				await tap(`${list} button[aria-label="Responder a ${LONG_NAME}"]`);
				const banded = await evaluate(BAND(composer));
				check(
					banded.band.height === 36 &&
						banded.lines <= 1.01 &&
						banded.cut &&
						banded.band.left >= banded.form.left - 0.5 &&
						banded.band.right <= banded.form.right + 0.5,
					`${where}: faixa de 36px numa linha, com reticências`,
					banded,
				);
				check(
					banded.close.left >= 0 &&
						banded.close.top >= 0 &&
						banded.close.right <= banded.window[0] &&
						banded.close.bottom <= banded.window[1] &&
						banded.hit,
					`${where}: o X da faixa está inteiro na tela`,
					banded.close,
				);
				check(
					banded.page <= 0 && banded.scrolls.length === 0,
					`${where}: a faixa sem rolagem lateral`,
					{ page: banded.page, scrolls: banded.scrolls },
				);
				await save(`${screen}-quote-${talk ? "talk" : "story"}`);
			}
		}

		const finger = (type, ...touchPoints) => tab("Input.dispatchTouchEvent", { type, touchPoints });
		const HELD_CASES = [
			["a última mensagem", STORY_LOG, "last"],
			["a primeira mensagem à vista", STORY_LOG, "first"],
			["a última da Conversa", TALK_LOG, "last"],
		];
		/** A finger drawn down near the right edge, clear of the menu; where the list was and is. */
		const drag = async (list) => {
			const scrollTop = () => evaluate(`${at(list)}.scrollTop`);
			const before = await scrollTop();
			const x = PHONE[0] - 20;
			await finger("touchStart", { x, y: 200 });
			for (let y = 240; y <= 400; y += 40) await finger("touchMove", { x, y });
			await finger("touchEnd");
			await settle();
			return { before, after: await scrollTop() };
		};
		for (const [screen, [what, list, which]] of ["table-player", "table-gm"].flatMap((screen) =>
			HELD_CASES.filter(([, list]) => screen === "table-player" || list === STORY_LOG).map(
				(held) => [screen, held],
			),
		)) {
			const where = `${screen} ${PHONE[0]}, segurar ${what}`;
			const talk = list === TALK_LOG;
			await open(screen, PHONE, talk ? { feed: TALK_FEED } : {});
			if (talk) await tap('header button[aria-label^="Conversa"]');
			await until(browser, at(`${list} article`), "as mensagens");
			await settle();
			const original = await evaluate(MESSAGE(list, which));
			await finger("touchStart", { x: original.x + 24, y: original.y + 12 });
			await until(browser, at('[role="menu"]'), "o menu da mensagem");
			await finger("touchEnd");
			await settle();
			const held = await evaluate(HELD);
			const { menu, copy } = held;
			const [width, height] = held.window;
			check(
				menu.width === 200 && held.items.length > 1 && held.items.every((item) => item === 44),
				`${where}: menu de 200px com ${held.items.length} itens de 44px`,
				{ menu, items: held.items },
			);
			const inside = (rect) =>
				rect.x >= 15.5 &&
				rect.y >= 15.5 &&
				rect.x + rect.width <= width - 15.5 &&
				rect.y + rect.height <= height - 15.5;
			check(inside(menu) && inside(copy), `${where}: os dois a 16px das bordas`, { menu, copy });
			const roomBelow = original.y + original.height + 8 + menu.height <= height - 16;
			if (talk) check(!roomBelow, `${where}: embaixo dela não cabe o menu`, { original, menu });
			const gap = roomBelow ? menu.y - (copy.y + copy.height) : copy.y - (menu.y + menu.height);
			check(
				Math.abs(gap - 8) <= 0.5,
				`${where}: menu ${roomBelow ? "abaixo" : "acima"} da mensagem, a 8px`,
				{ gap, menu, copy },
			);
			check(
				held.text === original.text &&
					Math.abs(copy.width - original.width) <= 0.5 &&
					Math.abs(copy.x - original.x) <= 0.5 &&
					(original.y < 16 || Math.abs(copy.y - original.y) <= 0.5),
				`${where}: a cópia fica onde a mensagem estava`,
				{ original, copy },
			);
			check(
				held.blur.includes("blur(4px)") &&
					held.background.width === width &&
					held.background.height === height,
				`${where}: a janela inteira desfocada`,
				{ blur: held.blur, background: held.background },
			);
			await save(`${screen}-held-${talk ? "talk" : which}`);

			const locked = await drag(list);
			check(
				locked.before === locked.after && (await evaluate(at('[role="menu"]') + " !== null")),
				`${where}: aberto, o dedo arrastado não rola a lista nem fecha o menu`,
				locked,
			);

			// A touch over a button of the header, far from the menu: only the menu closes.
			const target = await evaluate(rectOf('header button[aria-label^="Conversa"]'));
			const point = { x: target.x + target.width / 2, y: target.y + target.height / 2 };
			await finger("touchStart", point);
			await finger("touchEnd");
			await until(browser, '!document.querySelector("[role=menu]")', "o menu fechado");
			await settle();
			const after = await evaluate(`({
				dialogs: document.querySelectorAll('[role="dialog"]').length,
				background: document.querySelectorAll('[data-slot="message-backdrop"]').length,
				focused: document.activeElement.tagName,
			})`);
			check(
				after.dialogs === (talk ? 1 : 0) && after.background === 0 && after.focused === "ARTICLE",
				`${where}: o toque fora fecha só o menu${talk ? ", não a gaveta," : ""} e o foco volta à mensagem`,
				after,
			);
			// The same drag does scroll once the menu is gone: the check above could have failed.
			const free = await drag(list);
			check(free.after < free.before, `${where}: fechado, o mesmo arrasto rola a lista`, free);
		}

		await touch(false);
		for (const [screen, viewport] of MOUSE_SIZES.flatMap((viewport) =>
			["table-player", "table-gm"].map((screen) => [screen, viewport]),
		)) {
			const where = `${screen} ${viewport[0]} com mouse`;
			await open(screen, viewport);
			check(await evaluate('matchMedia("(pointer: fine)").matches'), `${where}: ponteiro fino`);
			await write(STORY_BOX, "Encosto a mão na porta.");
			await whisper();
			await size(SEND, `${where}: "Enviar"`);
			await size(TO, `${where}: "Para:"`);
			await size(BACK, `${where}: o X de "Para:"`, true);
			if (screen === "table-player") await size(ADD, `${where}: "+"`, true);
		}

		if (failures > 0) return fail(`${failures} conferências não passaram`);
		ok(
			"os botões medem 36px, o dedo ainda acerta em 44px, o menu de segurar cabe na tela e a citação e a faixa longas não passam da largura",
		);
		return 0;
	});
}

async function runLayout({ out }) {
	if (!out) usage("diga onde gravar: --out <arquivo>");
	return withApp(async (app) => {
		const result = await measureAll(app);
		writeFileSync(out, `${JSON.stringify(result, null, "\t")}\n`);
		ok(`${Object.keys(result).length} casos medidos em ${out}`);
		return 0;
	});
}

async function runDiff(_options, file) {
	let baseline;
	try {
		baseline = JSON.parse(readFileSync(file, "utf8"));
	} catch (error) {
		usage(`não consegui ler ${file} (${error.message})`);
	}
	return withApp(async (app) => {
		const result = await measureAll(app);
		const groups = { moved: [], textWidth: [], accepted: [] };
		for (const { name, size, id } of cases()) {
			if (!baseline[id]) {
				groups.moved.push(`${id}: não está na referência`);
				continue;
			}
			const found = compareCase(name, size[0], baseline[id], result[id]);
			for (const group of Object.keys(groups)) {
				groups[group].push(...found[group].map((line) => `${id}: ${line}`));
			}
		}
		if (groups.accepted.length > 0) {
			console.log(`apareceu e está previsto na UI-SPEC: ${groups.accepted.length}`);
			for (const line of groups.accepted) console.log(`  ${line}`);
		}
		console.log(`largura de texto (não reprova): ${groups.textWidth.length}`);
		for (const line of groups.textWidth) console.log(`  ${line}`);
		console.log(`mudou de lugar ou de tamanho: ${groups.moved.length}`);
		for (const line of groups.moved) console.log(`  ${line}`);
		if (groups.moved.length > 0) return fail("a tela não está como na referência");
		ok("nada mudou de lugar nem de tamanho");
		return 0;
	});
}

/** The screens of --only, or undefined for all of them. */
function screensOf(only) {
	const names = only?.split(",");
	const unknown = names?.filter((name) => !Object.hasOwn(SCREENS, name)) ?? [];
	if (unknown.length > 0) usage(`tela desconhecida: ${unknown.join(", ")}`);
	return names;
}

async function runShots({ out, only, off = false, reduced = false, size }) {
	const names = screensOf(only);
	const match = size === undefined ? null : /^(\d{2,4})x(\d{2,4})$/.exec(size);
	if (size !== undefined && !match) usage(`tamanho inválido: ${size} (exemplo: 740x420)`);
	const sizes = match ? [[Number(match[1]), Number(match[2])]] : SIZES;
	// Not a temporary folder of this run: the photos stay for whoever asked for them.
	const dir = out ? resolve(out) : mkdtempSync(join(tmpdir(), "ui-shots-"));
	mkdirSync(dir, { recursive: true });
	return withApp(async ({ open, photo }) => {
		const suffix = `${off ? "-off" : ""}${reduced ? "-reduced" : ""}`;
		for (const { name, size: window } of cases(names, sizes)) {
			await open(name, window, { off, reduced });
			const file = join(dir, `${name}-${window.join("x")}${suffix}.png`);
			writeFileSync(file, await photo());
			console.log(file);
		}
		return 0;
	});
}

/** Each picture: the file, the screen, the window, and what is clicked before it is taken. */
const PRINTS = [
	["inicio", "welcome", [1200, 800]],
	["mesa", "table-gm", [1200, 900]],
	["sussurro", "table-player", [1200, 900]],
	["participantes", "table-gm", [1200, 900], ["[role=tab][id*=participants]"]],
	["sessoes", "table-gm", [1200, 900], ["button:has(.lucide-book-open)"]],
	["convite", "table-gm", [1200, 900], ["button[aria-label='Mais opções']", "[role=menuitem]"]],
	["celular", "table-player", [390, 844]],
];

/** The address people see; the only place of the script that names it. */
const PUBLIC_URL = "https://rpgmesa.bsineleck.workers.dev";

async function runPrints({ out = join(repoDir, "docs/prints") }) {
	mkdirSync(out, { recursive: true });
	return withApp(async ({ open, click, browser }) => {
		for (const [file, name, [width, height], clicks = []] of PRINTS) {
			// The phone picture is taken with a finger, so it shows what a phone shows.
			const finger = file === "celular";
			await browser.tab("Emulation.setTouchEmulationEnabled", {
				enabled: finger,
				...(finger && { maxTouchPoints: 5 }),
			});
			await open(name, [width, height], { reduced: true, feed: SCENE });
			for (const selector of clicks) {
				await click(selector);
				await sleep(600);
			}
			// Out of the way, so nothing is drawn as if the mouse were over it.
			if (file !== "sessoes") {
				await browser.tab("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1, y: 1 });
			}
			// The link carries the address of this script's server; the first button starts focused.
			await browser.evaluate(`(() => {
				document.activeElement?.blur();
				for (const box of document.querySelectorAll("input[readonly]")) {
					box.value = box.value.replace(location.origin, ${JSON.stringify(PUBLIC_URL)});
				}
			})()`);
			await sleep(300);
			const clip = { x: 0, y: 0, width, height, scale: 1.5 };
			const { data } = await browser.tab("Page.captureScreenshot", { format: "png", clip });
			writeFileSync(join(out, `${file}.png`), Buffer.from(data, "base64"));
			ok(join(out, `${file}.png`));
		}
		return 0;
	});
}

async function runOrnaments({ only }) {
	const names = screensOf(only);
	return withApp(async ({ open, photo }) => {
		const problems = [];
		let count = 0;
		for (const { name, size, id } of cases(names)) {
			count++;
			// Still drawings, so the only difference between the two photos is the ornaments.
			const on = await open(name, size, { reduced: true });
			const onPhoto = await photo();
			const off = await open(name, size, { reduced: true, off: true });
			const offPhoto = await photo();
			for (const key of new Set([...Object.keys(on), ...Object.keys(off)])) {
				if (JSON.stringify(on[key]) === JSON.stringify(off[key])) continue;
				const [before, after] = [on, off].map((rects) => (rects[key] ? show(rects[key]) : "nada"));
				problems.push(`${id}: ${key} com enfeites ${before}, sem enfeites ${after}`);
			}
			if (onPhoto.equals(offPhoto)) problems.push(`${id}: nenhum enfeite aparece na foto`);
		}
		if (problems.length === 0) {
			ok(`${count} casos: os enfeites aparecem, e desligar não move nada`);
			return 0;
		}
		for (const line of problems) console.log(`  ${line}`);
		return fail("os enfeites movem a tela ou não aparecem");
	});
}

async function runThemes() {
	return withApp(async ({ open, photo, focusNext, press, click, browser }) => {
		const changed = [];
		for (const { name, size, id } of cases()) {
			// The browser does not always draw a rounded corner the same way twice (a few pixels, one
			// or two levels apart), even with one theme. A real difference never gives an equal pair.
			const photos = { light: [], dark: [] };
			let equal = false;
			for (let attempt = 0; attempt < PHOTO_ATTEMPTS && !equal; attempt++) {
				for (const scheme of ["light", "dark"]) {
					await open(name, size, { reduced: true, scheme });
					photos[scheme].push(await photo());
				}
				equal = photos.light.some((light) => photos.dark.some((dark) => light.equals(dark)));
			}
			if (!equal) changed.push(id);
		}
		let code = 0;
		if (changed.length === 0) {
			ok("nenhuma tela muda com o tema claro ou escuro do sistema");
		} else {
			for (const id of changed) console.log(`  ${id}`);
			code = fail(`${changed.length} casos mudam com o tema claro ou escuro do sistema`);
		}

		// jsdom draws no outline: only a browser sees a class that turns the focus off.
		await open("welcome", SIZES[2], { reduced: true });
		const focus = await focusNext();
		const drawn = `${focus.name}: contorno ${focus.style} de ${focus.width}`;
		if (focus.style !== "solid" || focus.width !== "2px") {
			return fail(`o foco do teclado não aparece (${drawn})`);
		}
		ok(`foco do teclado visível (${drawn})`);

		// G-02.2-8b: the Shift of a screenshot turned the outline of the last tab clicked on.
		await open("table-gm", SIZES[2], { reduced: true });
		await click("[role=tab][aria-selected=false]");
		const clicked = await press("Shift", "ShiftLeft", 16, 8);
		await press("ArrowLeft", "ArrowLeft", 37);
		// The tabs move the focus a moment after the key.
		await sleep(100);
		const next = await browser.evaluate(FOCUSED_OUTLINE);
		if (!clicked.name.startsWith("button:") || clicked.style !== "none") {
			return fail(`Shift depois de um clique desenha o foco (${clicked.name}: ${clicked.style})`);
		}
		if (next.style !== "solid") {
			return fail(`a seta depois de um clique não mostra o foco (${next.name}: ${next.style})`);
		}
		ok(
			`Shift depois de um clique não desenha o foco (${clicked.name}), e a seta desenha (${next.name})`,
		);
		return code;
	});
}

async function runMotion() {
	return withApp(async ({ open, browser }) => {
		const problems = [];
		let count = 0;
		const motion = () => browser.evaluate(ORNAMENTS_MOTION);
		for (const { name, size, id } of cases(["welcome", "table-gm"], [SIZES[0], SIZES[2]])) {
			count++;
			const expect = (condition, problem) => condition || problems.push(`${id}: ${problem}`);
			const all = (now, state) =>
				now.states.length > 0 && now.states.every((playState) => playState === state);

			await open(name, size, { reduced: true });
			const reduced = await motion();
			expect(reduced.drawn > 0, "nenhum enfeite na tela");
			expect(
				!reduced.states.includes("running"),
				`${reduced.states.length} animações com "reduzir movimento"`,
			);
			expect(
				reduced.opacities.every((opacity) => opacity === "0"),
				`fumaça ou estrela cadente à vista com "reduzir movimento" (${reduced.opacities})`,
			);

			await open(name, size);
			const moving = await motion();
			expect(moving.moving > 0 && all(moving, "running"), "nem todo enfeite está andando");
			expect(moving.still.length === 0, `sem animação: ${moving.still.join(", ")}`);

			await browser.evaluate(setHidden(true));
			await sleep(100);
			const paused = await motion();
			await sleep(300);
			const later = await motion();
			expect(paused.attribute === "paused", "a página escondida não recebeu data-motion");
			expect(all(paused, "paused"), "há animação andando com a página escondida");
			expect(
				paused.times.every((time, i) => time === later.times[i]),
				"o tempo das animações anda com a página escondida",
			);

			await browser.evaluate(setHidden(false));
			await sleep(100);
			const back = await motion();
			expect(back.attribute === null, "data-motion ficou depois de a página voltar");
			expect(all(back, "running"), "nem todo enfeite voltou a andar");
			expect(
				back.times.every((time, i) => time >= later.times[i] && time < later.times[i] + 1000),
				"as animações não continuaram de onde estavam",
			);
			console.log(
				`${id}: ${moving.moving} partes se mexem, ${reduced.states.length} com "reduzir movimento"`,
			);
		}
		if (problems.length === 0) {
			ok(`${count} casos: os enfeites se mexem, param e continuam quando devem`);
			return 0;
		}
		for (const line of problems) console.log(`  ${line}`);
		return fail("o movimento dos enfeites não é o da UI-SPEC");
	});
}

const TRACE_CATEGORIES = [
	"devtools.timeline",
	"disabled-by-default-devtools.timeline",
	"toplevel",
	"cc",
	"benchmark",
];

const oneDecimal = (value) => Math.round(value * 10) / 10;

/** Seconds of processor used so far by each process of the browser: { id: { type, cpuTime } }. */
async function processorTimes({ send }) {
	const { processInfo } = await send("SystemInfo.getProcessInfo");
	return Object.fromEntries(processInfo.map((one) => [one.id, one]));
}

/** Traces the browser while `act` runs, and counts what it drew. */
async function trace(browser, act) {
	const events = [];
	let finished;
	const complete = new Promise((done) => (finished = done));
	const listener = ({ method, params }) => {
		if (method === "Tracing.dataCollected") for (const one of params.value) events.push(one);
		if (method === "Tracing.tracingComplete") finished();
	};
	browser.listeners.add(listener);
	await browser.tab("Tracing.start", {
		traceConfig: { includedCategories: TRACE_CATEGORIES },
		transferMode: "ReportEvents",
	});
	const before = await processorTimes(browser);
	const startedAt = performance.now();
	await act();
	const seconds = (performance.now() - startedAt) / 1000;
	const after = await processorTimes(browser);
	await browser.tab("Tracing.end");
	await complete;
	browser.listeners.delete(listener);

	const pages = events.find((one) => one.name === "TracingStartedInBrowser")?.args.data.frames;
	const pid = pages?.find(({ url }) => url.includes("?visit="))?.processId;
	const main = events.find(
		(one) => one.name === "thread_name" && one.args.name === "CrRendererMain" && one.pid === pid,
	);
	if (!main) throw new Error("a gravação não tem a linha principal da página");
	const onMain = events.filter((one) => one.pid === main.pid && one.tid === main.tid);
	const perSecond = (list, name) =>
		oneDecimal(list.filter((one) => one.name === name).length / seconds);

	// Tasks inside a task are not counted twice.
	const tasks = onMain
		.filter((one) => /RunTask$/.test(one.name) && one.dur)
		.sort((a, b) => a.ts - b.ts || b.dur - a.dur);
	const frames = onMain.filter((one) => one.name === "ProxyMain::BeginMainFrame" && one.dur);
	const drawing = tasks.filter(({ ts, dur }) =>
		frames.some((frame) => frame.ts >= ts && frame.ts + frame.dur <= ts + dur),
	);
	const longest = (list) => oneDecimal(Math.max(0, ...list.map(({ dur }) => dur)) / 1000);
	let busy = 0;
	let end = 0;
	for (const { ts, dur } of tasks) {
		if (ts + dur <= end) continue;
		busy += ts + dur - Math.max(ts, end);
		end = ts + dur;
	}
	const commits = onMain.filter((one) => one.name === "Commit").length;
	/** Share of one core. */
	const share = (id) =>
		Math.round(((after[id].cpuTime - before[id].cpuTime) / seconds) * 100) / 100;
	const gpuId = Object.values(before).find(({ type }) => type === "GPU").id;
	return {
		seconds: Math.round(seconds * 100) / 100,
		framesShownPerSecond: perSecond(events, "Display::FrameDisplayed"),
		rasterTasksPerSecond: perSecond(events, "RasterTask"),
		paintPerSecond: perSecond(onMain, "Paint"),
		updateLayoutTreePerSecond: perSecond(onMain, "UpdateLayoutTree"),
		commitPerSecond: perSecond(onMain, "Commit"),
		longestTaskMs: longest(tasks),
		// The longest of the tasks that draw a frame: the others are the app's own code.
		longestFrameTaskMs: longest(drawing),
		mainThreadPercent: oneDecimal(busy / 10_000 / seconds),
		// Of the frames that went through the main thread; the others cost it nothing.
		mainThreadMsPerFrame: commits === 0 ? null : oneDecimal(busy / 1000 / commits),
		processor: { renderer: share(pid), gpu: share(gpuId) },
	};
}

const REST_MS = 2_000;
const SCROLL_PX = 1_600;
const SCROLL_PX_PER_SECOND = 900;
const PERF_SIZE = [1280, 800];
/**
 * How many scrolls at each limit of the processor. The longest task of two equal scrolls may be 30%
 * apart: with 5 at 6x, two runs in a row did not agree on the pass line.
 */
const SCROLLS = { 4: 5, 6: 12 };

/** The table with a full feed, `wait` ms before a measure; answers where its feed is. */
async function openFullFeed({ open, browser }, off, wait) {
	await open("table-gm", PERF_SIZE, { off, feed: FULL_FEED });
	await browser.evaluate(beforeMeasure(wait));
	await sleep(wait);
	const box = await browser.evaluate(FEED_BOX);
	const messages = FULL_FEED.story.length;
	if (box.messages !== messages) {
		throw new Error(`o feed tem ${box.messages} mensagens, e não ${messages}`);
	}
	return box;
}

async function measureRest(app, off) {
	await openFullFeed(app, off, 1_500);
	// Without the limit: the limit itself keeps a core busy.
	return trace(app.browser, () => sleep(REST_MS));
}

/** From zero every time: a feed that already scrolled has less left to draw. */
async function measureScroll(app, off, rate) {
	const { tab, evaluate } = app.browser;
	const box = await openFullFeed(app, off, 600);
	await tab("Emulation.setCPUThrottlingRate", { rate });
	const scroll = await trace(app.browser, () =>
		tab("Input.synthesizeScrollGesture", {
			x: Math.round(box.x),
			y: Math.round(box.y),
			yDistance: SCROLL_PX,
			speed: SCROLL_PX_PER_SECOND,
			gestureSourceType: "mouse",
		}),
	);
	await tab("Emulation.setCPUThrottlingRate", { rate: 1 });
	const scrolled = box.top - (await evaluate(FEED_BOX)).top;
	if (Math.abs(scrolled - SCROLL_PX) > 50) {
		throw new Error(`o feed rolou ${Math.round(scrolled)}px, e não ${SCROLL_PX}px`);
	}
	// Nothing to learn from the share of a processor that is being held back.
	delete scroll.processor;
	return scroll;
}

/**
 * The two runs, with the ornaments on and off, taking turns so that both get the same machine.
 */
async function measureCost(app) {
	const runs = [false, true].map((off) => ({ off, rest: null, scroll4x: [], scroll6x: [] }));
	for (const run of runs) run.rest = await measureRest(app, run.off);
	for (const [rate, scrolls] of Object.entries(SCROLLS)) {
		for (let i = 0; i < scrolls; i++) {
			for (const run of i % 2 ? runs.toReversed() : runs) {
				run[`scroll${rate}x`].push(await measureScroll(app, run.off, Number(rate)));
			}
		}
	}
	const withMean = (scrolls) => {
		const mean = {};
		for (const name of Object.keys(scrolls[0])) {
			mean[name] = oneDecimal(scrolls.reduce((sum, one) => sum + one[name], 0) / scrolls.length);
		}
		return { mean, each: scrolls };
	};
	return runs.map(({ rest, scroll4x, scroll6x }) => ({
		rest,
		scroll4x: withMean(scroll4x),
		scroll6x: withMean(scroll6x),
	}));
}

/**
 * The pass line (RESEARCH A3; the author judges "fluido").
 *
 * The two longest tasks only warn, by the author's decision, keeping every ornament: the one that
 * draws a frame since 2026-12-26 (two runs in a row disagreed on it) and the longest of all since
 * 2026-12-29 (once the app got lighter, what is left of it is mostly a frame being drawn). The app
 * goes over both limits without the ornaments too. The other parts still fail the run.
 */
function judge(on, off) {
	const atRest = (name, key, limit) => ({
		part: `parado, ${name} por segundo`,
		passed: on.rest[key] <= limit,
		detail: `${on.rest[key]} (sem enfeites ${off.rest[key]}), limite ${limit}`,
	});
	const longest = (name, key, limit) => {
		const [value, without] = [on, off].map(({ scroll6x }) => ({
			worst: Math.max(...scroll6x.each.map((one) => one[key])),
			mean: scroll6x.mean[key],
		}));
		const warning = value.worst > limit;
		const difference = oneDecimal(value.mean - without.mean);
		return {
			part: `rolando a 6x, ${name}`,
			passed: true,
			warning,
			detail:
				`pior ${value.worst} ms, média ${value.mean} ` +
				`(sem enfeites: pior ${without.worst}, média ${without.mean}), limite ${limit}` +
				(warning ? `; diferença de ${difference} ms na média` : ""),
		};
	};
	const [frames, framesWithout] = [on, off].map((run) => run.scroll6x.mean.framesShownPerSecond);
	return [
		atRest("Paint", "paintPerSecond", 0),
		atRest("UpdateLayoutTree", "updateLayoutTreePerSecond", 0),
		atRest("Commit", "commitPerSecond", 0),
		atRest("raster", "rasterTasksPerSecond", 5),
		{
			part: "rolando a 6x, quadros por segundo",
			passed: frames >= framesWithout * 0.9,
			detail: `${frames} (sem enfeites ${framesWithout}), mínimo de 90% deles`,
		},
		longest("maior tarefa que desenha um quadro", "longestFrameTaskMs", 50),
		longest("maior tarefa de todas", "longestTaskMs", 50),
	];
}

const VERDICTS = {
	true: "passa",
	false: "REPROVA",
	warning: "aviso",
};

/** The numbers of the two runs, in pt-BR. */
function printCost(runs) {
	const columns = {
		"quadros/s": "framesShownPerSecond",
		"raster/s": "rasterTasksPerSecond",
		"Paint/s": "paintPerSecond",
		"estilo/s": "updateLayoutTreePerSecond",
		"Commit/s": "commitPerSecond",
		"maior tarefa ms": "longestTaskMs",
		"maior quadro ms": "longestFrameTaskMs",
		"ms por quadro": "mainThreadMsPerFrame",
		"linha principal %": "mainThreadPercent",
	};
	const table = [["momento", "enfeites", ...Object.keys(columns), "processador (página + vídeo)"]];
	for (const [key, moment] of [
		["rest", "parado"],
		["scroll4x", "rolando 4x"],
		["scroll6x", "rolando 6x"],
	]) {
		for (const [name, run] of Object.entries(runs)) {
			const { processor, ...numbers } = run[key].mean ?? run[key];
			table.push([
				moment,
				name,
				...Object.values(columns).map((column) => String(numbers[column] ?? "-")),
				processor ? `${processor.renderer} + ${processor.gpu}` : "-",
			]);
		}
	}
	const widths = table[0].map((_, i) => Math.max(...table.map((row) => row[i].length)));
	for (const row of table) console.log(row.map((cell, i) => cell.padEnd(widths[i])).join("  "));
}

async function runPerf({ out = join(repoDir, PERF_FILE) }) {
	return withApp(async (app) => {
		const { browser } = app;
		const { product } = await browser.send("Browser.getVersion");
		const { gpu } = await browser.send("SystemInfo.getInfo");
		const [ornamentsOn, ornamentsOff] = await measureCost(app);
		const verdict = judge(ornamentsOn, ornamentsOff);
		const result = {
			date: new Date().toISOString(),
			browser: product,
			graphicsCard: gpu.auxAttributes?.glRenderer ?? gpu.devices[0]?.deviceString,
			monitorHz: await browser.evaluate(FRAME_RATE),
			window: PERF_SIZE.join("x"),
			messages: FULL_FEED.story.length,
			ornamentsOn,
			ornamentsOff,
			verdict,
		};
		writeFileSync(out, `${JSON.stringify(result, null, "\t")}\n`);
		console.log(`${result.browser}, ${result.graphicsCard}, ${result.monitorHz} Hz`);
		printCost({ ligados: ornamentsOn, desligados: ornamentsOff });
		for (const { part, passed, warning, detail } of verdict) {
			const outcome = warning ? "warning" : String(passed);
			console.log(`${VERDICTS[outcome]}: ${part}: ${detail}`);
		}
		if (verdict.some(({ passed }) => !passed)) return fail("fora da linha de aprovação");
		ok(`dentro da linha de aprovação; números em ${out}`);
		return 0;
	});
}

const [modeName, ...rest] = process.argv.slice(2);
const mode = Object.hasOwn(MODES, modeName ?? "") ? MODES[modeName] : usage("diga o que fazer");
let parsed;
try {
	parsed = parseArgs({ args: rest, options: mode.options, allowPositionals: true });
} catch (error) {
	usage(error.message);
}
if (parsed.positionals.length !== (mode.file ? 1 : 0)) {
	usage(mode.file ? "diga qual é o arquivo de referência" : `sobrou: ${parsed.positionals}`);
}

const startedAt = Date.now();
let exitCode = 1;
try {
	exitCode = await mode.run(parsed.values, parsed.positionals[0]);
} catch (error) {
	fail(error.message);
} finally {
	cleanUp();
}
console.log(`tempo: ${Math.round((Date.now() - startedAt) / 100) / 10} s`);
process.exit(exitCode);
