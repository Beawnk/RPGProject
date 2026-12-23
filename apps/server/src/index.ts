import { createApp } from "./http/app";
import { requireDevice } from "./http/auth";
import { chapters } from "./http/routes/chapters";
import { devices } from "./http/routes/devices";
import { invites } from "./http/routes/invites";
import { me } from "./http/routes/me";
import { recovery } from "./http/routes/recovery";
import { tables } from "./http/routes/tables";

const app = createApp();

/** The only /api routes that work without a device token. */
const isPublic = (method: string, path: string) =>
	(method === "GET" && path === "/api/health") ||
	(method === "POST" && path === "/api/devices") ||
	(method === "GET" && /^\/api\/invites\/[^/]+\/preview$/.test(path)) ||
	// The WebSocket upgrade carries a one-time ticket instead of the token (TableRoom.fetch).
	(method === "GET" && /^\/api\/tables\/[^/]+\/ws$/.test(path));

// Every other /api request (even an unknown path) needs a valid Bearer token: 401 otherwise.
app.use("/api/*", async (c, next) => {
	if (isPublic(c.req.method, c.req.path)) return next();
	return requireDevice(c, next);
});

app.get("/api/health", (c) => c.json({ ok: true }, 200));
app.route("/api/devices", devices);
app.route("/api/tables", tables);
app.route("/api/tables", chapters);
app.route("/api/tables", recovery);
app.route("/api/invites", invites);
app.route("/api/me", me);

export default app;
export { Directory } from "./rooms/Directory";
export { TableRoom } from "./rooms/TableRoom";
