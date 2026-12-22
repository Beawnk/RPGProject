// Walking-skeleton check (PLAT-03): the Worker serves the SPA and the create-table path works.
// Run through scripts/with-local-worker.mjs, which sets BASE_URL. Global fetch only.
const BASE_URL = process.env.BASE_URL ?? "http://localhost:8787";

function ok(message) {
	console.log(`ok: ${message}`);
}

function fail(message) {
	console.error(`falhou: ${message}`);
	process.exit(1);
}

async function request(path, init) {
	try {
		return await fetch(`${BASE_URL}${path}`, init);
	} catch (error) {
		fail(`sem resposta de ${path} (${error instanceof Error ? error.message : error})`);
	}
}

const page = await request("/");
const html = await page.text();
if (!page.ok || !html.includes('lang="pt-BR"') || !html.includes("Mesa de RPG")) {
	fail('a página inicial não veio com lang="pt-BR" e o título Mesa de RPG (rodou npm run build?)');
}
ok("a página inicial é o app, em pt-BR");

const deviceResponse = await request("/api/devices", {
	method: "POST",
	headers: { "Content-Type": "application/json" },
	body: JSON.stringify({ displayName: "Bea" }),
});
const device = await deviceResponse.json().catch(() => ({}));
if (deviceResponse.status !== 201 || typeof device.token !== "string") {
	fail(`criar aparelho respondeu ${deviceResponse.status}`);
}
ok("aparelho criado com um token");

const auth = { Authorization: `Bearer ${device.token}`, "Content-Type": "application/json" };
const clientCmdId = crypto.randomUUID().replace(/-/g, "");
const tableResponse = await request("/api/tables", {
	method: "POST",
	headers: auth,
	body: JSON.stringify({ name: "Mesa do teste", clientCmdId }),
});
const created = await tableResponse.json().catch(() => ({}));
if (tableResponse.status !== 201 || typeof created.tableId !== "string") {
	fail(`criar mesa respondeu ${tableResponse.status}`);
}
ok(`mesa criada (${created.tableId})`);

const snapshotResponse = await request(`/api/tables/${created.tableId}/snapshot`, {
	headers: auth,
});
const snapshot = await snapshotResponse.json().catch(() => ({}));
// Table-level lines belong to the Conversa window (Phase 2 D-34).
if (!snapshotResponse.ok || snapshot.conversation?.events?.[0]?.type !== "table.created") {
	fail(`a conversa da mesa não trouxe table.created (status ${snapshotResponse.status})`);
}
ok("a conversa da mesa tem o evento table.created");
