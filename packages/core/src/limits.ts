/** Seats for players at one table (the GM seat is extra); the single source for this limit. */
export const MAX_PLAYERS = 6;
/** Maximum characters (code points after normalizeText) of one feed message. */
export const MAX_MESSAGE_CHARS = 8000;
/** The composer shows the counter from this many characters on (80%). */
export const MESSAGE_COUNTER_FROM = 6400;
/** The counter is announced live to screen readers from this many characters on (95%). */
export const MESSAGE_COUNTER_LIVE_FROM = 7600;
/** Default lifetime of an invite code, in days. */
export const INVITE_TTL_DAYS = 7;
export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** Maximum characters (code points) of a display name. */
export const MAX_DISPLAY_NAME_CHARS = 32;
/** Maximum characters (code points) of a table name. */
export const MAX_TABLE_NAME_CHARS = 60;
/** Lifetime of a one-time WebSocket ticket, in milliseconds. */
export const WS_TICKET_TTL_MS = 60000;
/** The client pings the table's socket this often (answered by the room's auto-response). */
export const PING_INTERVAL_MS = 25000;
/** No "pong" within this time after a ping: the client drops the socket and reconnects. */
export const PONG_TIMEOUT_MS = 10000;
/**
 * A socket whose last ping (or connection, if it never pinged) is older than this is gone.
 * 2.5 min: a hidden browser tab (the web fallback, PLAT-03) has its timers throttled to about one
 * per minute, so the 25 s ping can arrive about 60 s apart. A normal close still drops presence at
 * once (webSocketClose); only a socket that vanished silently (a laptop that slept) stays online
 * up to this long. Author's decision of 2026-12-17.
 */
export const PRESENCE_STALE_MS = 150000;
/** After this long without reconnecting, the connection band says it could not reconnect. */
export const RECONNECT_FAILED_AFTER_MS = 30000;
/** How long "Conectado de novo." stays on screen after a reconnection. */
export const RECONNECTED_NOTICE_MS = 3000;
