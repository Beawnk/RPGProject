import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { PRODUCTION_SERVER_URL } from "./config";

/**
 * Pitfall 9 / D-21: config.ts is the single source of the server address, but tauri.conf.json
 * (JSON, cannot import TS) repeats its host in the CSP. These tests keep the two in sync and pin
 * the identity, installer and security settings the plan decided (D-26, PLAT-03, PLAT-06).
 */
function readJson<T>(relative: string): T {
	return JSON.parse(readFileSync(fileURLToPath(new URL(relative, import.meta.url)), "utf8")) as T;
}

type TauriConf = {
	identifier: string;
	productName: string;
	app: {
		windows: { label: string; title: string; useHttpsScheme?: boolean }[];
		security: {
			csp: string;
			devCsp: string;
			dangerousDisableAssetCspModification: string[] | boolean;
		};
	};
	bundle: {
		targets: string[];
		windows: { nsis: { installMode: string; languages: string[] } };
	};
};

const conf = readJson<TauriConf>("../src-tauri/tauri.conf.json");
const capability = readJson<{ windows: string[]; permissions: string[] }>(
	"../src-tauri/capabilities/default.json",
);
const host = new URL(PRODUCTION_SERVER_URL).host;

/** Splits "a b; c d" into { a: ["b"], c: ["d"] }. */
function directives(csp: string): Record<string, string[]> {
	const out: Record<string, string[]> = {};
	for (const part of csp.split(";")) {
		const [name, ...values] = part.trim().split(/\s+/);
		if (name) out[name] = values;
	}
	return out;
}

describe("tauri.conf.json identity (D-26)", () => {
	it("uses the final identifier and the pt-BR product name", () => {
		expect(conf.identifier).toBe("dev.bea.rpgproject");
		expect(conf.productName).toBe("Mesa de RPG");
	});

	it("has one main window titled Mesa de RPG on the default http scheme", () => {
		const main = conf.app.windows.find((w) => w.label === "main");
		expect(main?.title).toBe("Mesa de RPG");
		// Changing useHttpsScheme moves localStorage/IndexedDB: it must stay unset (false).
		expect(main?.useHttpsScheme).toBeUndefined();
	});
});

describe("installer (PLAT-06)", () => {
	it("builds only a per-user NSIS installer in Brazilian Portuguese", () => {
		expect(conf.bundle.targets).toEqual(["nsis"]);
		expect(conf.bundle.windows.nsis.installMode).toBe("currentUser");
		expect(conf.bundle.windows.nsis.languages.some((l) => /portuguese/i.test(l))).toBe(true);
	});
});

describe("security (PLAT-03, T-03-01, T-03-03)", () => {
	it("grants only core:default to the main window", () => {
		expect(capability.windows).toEqual(["main"]);
		expect(capability.permissions).toEqual(["core:default"]);
	});

	it("keeps script injection protection and only disables style-src nonces", () => {
		const disabled = conf.app.security.dangerousDisableAssetCspModification;
		expect(Array.isArray(disabled) && disabled).toEqual(["style-src"]);
		const csp = directives(conf.app.security.csp);
		expect(csp["script-src"]).toEqual(["'self'"]);
		expect(csp["default-src"]).toEqual(["'self'"]);
	});

	it("connect-src reaches only self, IPC and the PRODUCTION_SERVER_URL host", () => {
		const connect = directives(conf.app.security.csp)["connect-src"];
		expect(connect).toContain(`https://${host}`);
		expect(connect).toContain(`wss://${host}`);
		const allowed = ["'self'", "ipc:", "http://ipc.localhost", `https://${host}`, `wss://${host}`];
		expect(connect.filter((source) => !allowed.includes(source))).toEqual([]);
	});

	it("devCsp adds only the Vite dev server to the production connect-src", () => {
		const connect = directives(conf.app.security.devCsp)["connect-src"];
		expect(connect).toContain(`https://${host}`);
		expect(connect).toContain(`wss://${host}`);
		const prod = directives(conf.app.security.csp)["connect-src"];
		const extra = connect.filter((source) => !prod.includes(source));
		expect(extra.sort()).toEqual(["http://localhost:5173", "ws://localhost:5173"]);
	});
});
