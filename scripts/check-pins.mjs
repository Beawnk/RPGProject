// D-29: every direct dependency must stay on the exact version the author approved.
// Fails when a range (^, ~), "latest" or "*" slips in. Exceptions: typescript (~6.0.x, so it
// never floats to 7.x) and the internal workspace package @rpg/core ("*").
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const manifests = [
	"package.json",
	"packages/core/package.json",
	"apps/server/package.json",
	"apps/desktop/package.json",
];
const sections = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"];

const problems = [];
for (const manifest of manifests) {
	const pkg = JSON.parse(readFileSync(root + manifest, "utf8"));
	for (const section of sections) {
		for (const [name, version] of Object.entries(pkg[section] ?? {})) {
			if (name === "@rpg/core" && version === "*") continue;
			if (name === "typescript" && /^~6\.0\.\d+$/.test(version)) continue;
			const floating =
				version.startsWith("^") ||
				version.startsWith("~") ||
				version === "latest" ||
				version === "*" ||
				!/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(version);
			if (floating) problems.push(`${manifest} ${section}: ${name}@${version}`);
		}
	}
}

if (problems.length > 0) {
	console.error("Dependencies not pinned to an exact approved version:");
	for (const problem of problems) console.error(`  - ${problem}`);
	process.exit(1);
}
console.log(`check:pins ok (${manifests.length} manifests)`);
