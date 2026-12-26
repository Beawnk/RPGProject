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
//   themes                    exits 1 when a screen changes with the light or dark theme of the
//                             system, or when the keyboard focus draws no outline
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
		reason: "o peso 500 do texto (plano 02.2-02) quebra uma frase em duas linhas; rever no 02.2-11",
		renamed: {},
		mayAppear: [],
		moves: [
			// Join, 1024px or more: "Recebeu um código de recuperação? Use este mesmo campo." takes a
			// second line, and what is below it goes 20px down.
			{ screen: "join", key: /^(\[data-slot=card\]|form)$/, dh: 20, from: 1024 },
			{ screen: "join", key: /^button:Entrar na mesa$/, dy: 20, from: 1024 },
			{ screen: "join", key: /^button:Trocar nome$/, dx: 4.2, dy: 20, from: 1024 },
			// Table, 360px: "Sem conexão. Seu texto fica guardado aqui." (composer, while the table
			// opens) takes a second line. The feed goes to its end with that taller composer, so the
			// messages stay scrolled 20px further. The final layout is the same.
			{ screen: "table-gm", key: /^header#\d+$/, dy: -20, at: [360] },
			{ screen: "table-player", key: /^header#\d+$/, dy: -20, at: [360] },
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
	themes: { run: runThemes, options: {} },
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
		`${problem}\nuso: node scripts/ui-measure.mjs <layout|diff|shots|ornaments|themes>`,
	);
	console.error("  layout --out <arquivo>");
	console.error("  diff <referencia.json>");
	console.error("  shots [--out <pasta>] [--only a,b] [--off] [--reduced] [--size LxA]");
	console.error("  ornaments [--only a,b]");
	console.error("  themes");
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
	const inlined = readdirSync(assets).filter(
		(name) =>
			name.endsWith(".css") && readFileSync(join(assets, name), "utf8").includes("data:font"),
	);
	if (inlined.length > 0) {
		throw new Error(`fonte embutida em ${inlined.join(", ")}: a CSP (font-src 'self') a bloqueia`);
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
const event = (seq, type, seatId, body, chapterNumber = 1) => ({
	seq,
	type,
	seatId,
	body,
	createdAt: T0 + seq * 60_000,
	chapterNumber,
	audience: { kind: "table" },
	targetSeq: null,
});
const page = (events) => ({
	events,
	hasMoreBefore: false,
	hasMoreAfter: false,
	beforeCursor: events[0].seq,
	afterCursor: events.at(-1).seq,
});
const story = Array.from({ length: 45 }, (_, i) => event(i + 3, ...STORY_KINDS[i % 3]));
const conversation = [event(50, "ooc", "p1", "Alguém quer pizza?", null)];
const HEAD_SEQ = 60;

const myTables = [1, 2, 3].map((n) => ({
	tableId: n === 1 ? TABLE_ID : TABLE_ID.replace(/^6/, String(n)),
	tableName: `A Sala Escura ${n}`,
	role: n === 1 ? "gm" : "player",
	joinedAt: n,
}));

/** The answer of one address: a body, null for "device unknown" (401), undefined when missing. */
function answer(url, { named = true, seatId = "gm" }) {
	const cursors = { conversationCursor: HEAD_SEQ, conversationUnread: 0 };
	const room = { mySeatId: seatId, seats, chapters, headSeq: HEAD_SEQ, ...cursors };
	if (url === "/api/devices/me") return named ? { deviceId: "d", displayName: "Bea" } : null;
	if (url === "/api/me/tables") return { tables: myTables, moved: [] };
	if (url.endsWith("/snapshot")) {
		return {
			...room,
			table: { id: TABLE_ID, name: "A Sala Escura", createdAt: 1 },
			story: { chapterNumber: 1, page: page(story) },
			conversation: page(conversation),
		};
	}
	if (url.includes("/events?after=")) return { ...room, events: [], scannedThrough: HEAD_SEQ };
	if (url.endsWith("/ws-ticket")) return { ticket: "x" };
	if (url.endsWith("/read-cursor")) return { seq: HEAD_SEQ };
	return undefined;
}

const MIME = {
	".html": "text/html",
	".js": "text/javascript",
	".css": "text/css",
	".woff2": "font/woff2",
	".svg": "image/svg+xml",
};

/** `api.screen` picks the answers; `api.lastAt` tells when the page last asked for something. */
async function serveApp(dist) {
	const api = { screen: SCREENS.welcome, lastAt: 0, missing: new Set() };
	const server = createServer((request, response) => {
		const url = request.url ?? "/";
		if (url.startsWith("/api/")) {
			api.lastAt = Date.now();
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
	let lastId = 0;
	await new Promise((done, reject) => {
		socket.onopen = done;
		socket.onerror = () => reject(new Error("não consegui falar com o navegador"));
	});
	socket.onmessage = ({ data }) => {
		const message = JSON.parse(data);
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
const beforeApp = (ornamentsOff) => `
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
				this.say(JSON.stringify({ v: 2, type: "presence", online: ["gm", "p1"] }));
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

const FONTS_AND_FRAME = `document.fonts.ready.then(() =>
	new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))))`;

// ---------------------------------------------------------------------------------------------
// One screen at one size

/** Runs `work` with the app built, served and a browser open, and undoes everything at the end. */
async function withApp(work) {
	const dist = await buildApp();
	const { api, server, base } = await serveApp(dist);
	const browser = await openBrowser();
	let visit = 0;
	let script = null;

	/** Opens a screen from zero and waits until it stops changing; answers its measures. */
	async function open(name, [width, height], options = {}) {
		const { off = false, reduced = false, scheme = "dark" } = options;
		const { tab, evaluate } = browser;
		if (script) await tab("Page.removeScriptToEvaluateOnNewDocument", { identifier: script });
		const added = await tab("Page.addScriptToEvaluateOnNewDocument", { source: beforeApp(off) });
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
		api.screen = SCREENS[name];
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
			if (same >= 2) return rects;
		}
		throw new Error(`${width} ${name}: a tela não parou de mudar em ${SETTLE_TIMEOUT_MS / 1000} s`);
	}

	async function photo() {
		const { data } = await browser.tab("Page.captureScreenshot", { format: "png" });
		return Buffer.from(data, "base64");
	}

	/** A real Tab key, so the browser counts the focus as coming from the keyboard. */
	async function focusNext() {
		for (const type of ["keyDown", "keyUp"]) {
			await browser.tab("Input.dispatchKeyEvent", {
				type,
				key: "Tab",
				code: "Tab",
				windowsVirtualKeyCode: 9,
			});
		}
		return browser.evaluate(FOCUSED_OUTLINE);
	}

	try {
		const code = await work({ open, photo, focusNext });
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
	return withApp(async ({ open, photo, focusNext }) => {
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
		return code;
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
