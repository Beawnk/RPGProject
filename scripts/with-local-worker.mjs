// Runs a command against a local `wrangler dev` that this script starts and stops itself.
// Usage: node scripts/with-local-worker.mjs <command> [args...]
// The command gets BASE_URL=http://localhost:8787. Only the process tree started here is
// stopped (by its own PID); a server that was already running is never touched (T-02-04).
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const PORT = 8787;
const BASE_URL = `http://localhost:${PORT}`;
const HEALTH_URL = `${BASE_URL}/api/health`;
const START_TIMEOUT_MS = 60_000;
const POLL_MS = 500;
const isWindows = process.platform === "win32";
const serverDir = fileURLToPath(new URL("../apps/server", import.meta.url));

const command = process.argv.slice(2);
if (command.length === 0) {
	console.error("uso: node scripts/with-local-worker.mjs <comando> [argumentos...]");
	process.exit(2);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function healthy() {
	try {
		const response = await fetch(HEALTH_URL, { signal: AbortSignal.timeout(1000) });
		return response.ok;
	} catch {
		return false;
	}
}

/** Quotes one argument for cmd.exe / sh when the command runs through a shell. */
function quote(arg) {
	return /^[\w@%+=:,./\\-]+$/.test(arg) ? arg : `"${arg.replace(/"/g, '\\"')}"`;
}

let wrangler = null;
let stopping = false;

function stopWrangler() {
	if (!wrangler || wrangler.exitCode !== null || stopping) return;
	stopping = true;
	const pid = wrangler.pid;
	if (isWindows) {
		spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" });
	} else {
		try {
			process.kill(-pid, "SIGTERM");
		} catch {
			// already gone
		}
	}
}

async function waitStopped() {
	for (let i = 0; i < 20 && (await healthy()); i++) await sleep(250);
}

function prefixOutput(stream, target) {
	let buffer = "";
	stream.setEncoding("utf8");
	stream.on("data", (chunk) => {
		buffer += chunk;
		const lines = buffer.split(/\r?\n/);
		buffer = lines.pop() ?? "";
		for (const line of lines) target.write(`[wrangler] ${line}\n`);
	});
}

process.on("SIGINT", () => {
	stopWrangler();
	process.exit(130);
});

let exitCode = 1;
try {
	if (await healthy()) {
		console.error("porta 8787 já está em uso: pare o servidor local antes");
		process.exit(1);
	}

	wrangler = spawn(`npx wrangler dev --port ${PORT}`, {
		cwd: serverDir,
		shell: true,
		detached: !isWindows,
		stdio: ["ignore", "pipe", "pipe"],
	});
	prefixOutput(wrangler.stdout, process.stdout);
	prefixOutput(wrangler.stderr, process.stderr);

	const deadline = Date.now() + START_TIMEOUT_MS;
	let up = false;
	while (Date.now() < deadline) {
		if (wrangler.exitCode !== null) break;
		if (await healthy()) {
			up = true;
			break;
		}
		await sleep(POLL_MS);
	}
	if (!up) {
		console.error(
			"falhou: o wrangler dev não respondeu em 60 s (suspeite primeiro do Kaspersky bloqueando o workerd.exe)",
		);
		exitCode = 1;
	} else {
		const child = spawn(command.map(quote).join(" "), {
			stdio: "inherit",
			shell: true,
			env: { ...process.env, BASE_URL },
		});
		exitCode = await new Promise((resolve) => {
			child.on("exit", (code) => resolve(code ?? 1));
			child.on("error", () => resolve(1));
		});
	}
} finally {
	stopWrangler();
	await waitStopped();
}
process.exit(exitCode);
