/** Seats for players at one table (the GM seat is extra); the single source for this limit. */
export const MAX_PLAYERS = 6;
/** Maximum characters (code points after normalizeText) of one feed message. */
export const MAX_MESSAGE_CHARS = 8000;
/** FEED-10: the most blocks one message can have (Phase 2.1 UI-SPEC, 'O "+"'). */
export const MAX_BLOCKS = 10;
/** FEED-11: the most characters (code points) of the excerpt an answer shows, "…" included. */
export const MAX_QUOTE_CHARS = 200;
/** The composer shows the counter from this many characters on (80%). */
export const MESSAGE_COUNTER_FROM = 6400;
/** The counter is announced live to screen readers from this many characters on (95%). */
export const MESSAGE_COUNTER_LIVE_FROM = 7600;
/** Default lifetime of an invite code, in days. */
export const INVITE_TTL_DAYS = 7;
export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** Phase 2 D-21: lifetime of the code that gives one seat back, in milliseconds (24 hours). */
export const RECOVERY_TTL_MS = 24 * 60 * 60 * 1000;
/** Maximum characters (code points) of a display name. */
export const MAX_DISPLAY_NAME_CHARS = 32;
/** Maximum characters (code points) of a table name. */
export const MAX_TABLE_NAME_CHARS = 60;
/** Maximum characters (code points) of a chapter's optional title (Phase 2 D-14, UI-SPEC D4). */
export const MAX_CHAPTER_TITLE_CHARS = 60;
/** Phase 2 D-13: visible rows in one window of the feed (a chapter or the Conversa). */
export const FEED_PAGE_SIZE = 50;
/** Phase 2 D-33: rows of the log (visible or not) the server looks at per catch-up request. */
export const CATCH_UP_PAGE = 200;
/**
 * Phase 2 D-33: with more events missing than this (counted in seq, so hidden ones too), the app
 * reloads the table as if it had just been opened instead of catching up page by page.
 */
export const CATCH_UP_MAX_EVENTS = 1000;
/**
 * FEED-05: texts of one message in one answer: the original and its newest edits, so an answer never
 * grows without limit. Older edits in between stay stored and are left out of the answer.
 */
export const MAX_VERSIONS = 100;
/** Phase 2 D-29: the count of unread messages stops here, and the screen shows "9+". */
export const UNREAD_CAP = 10;
/** Reads of the Conversa are sent to the server together, this long after the last one. */
export const READ_CURSOR_DELAY_MS = 2000;
/** Wait before a failed catch-up (or snapshot) is asked again, while the socket stays open. */
export const CATCH_UP_RETRY_MS = 3000;
/** Lifetime of a one-time WebSocket ticket, in milliseconds. */
export const WS_TICKET_TTL_MS = 60000;
/** The client pings the table's socket this often (answered by the room's auto-response). */
export const PING_INTERVAL_MS = 25000;
/**
 * No "pong" within this time after a ping counts as one miss; MAX_MISSED_PONGS misses in a row
 * drop the socket and the client reconnects.
 */
export const PONG_TIMEOUT_MS = 10000;
/**
 * Pings in a row without a "pong" before the client drops the socket and reconnects; any pong
 * resets the count. 2 tolerates one lost pong on a shaky network (author, 2026-12-17).
 */
export const MAX_MISSED_PONGS = 2;
/**
 * How long one WebSocket attempt may take to open. partysocket starts this timer after the URL
 * provider, so it covers the handshake only (the ticket POST is bounded by REQUEST_TIMEOUT_MS in
 * the desktop api.ts). partysocket's 4 s default looped attempts on a slow network (answers up to
 * 3.5 s); author, 2026-12-17.
 */
export const WS_CONNECT_TIMEOUT_MS = 10000;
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
/**
 * A drop shorter than this shows nothing (no "Conexão perdida…", no "Conectado de novo.") and the
 * composer keeps "Enviar" on, because sending is HTTP; author, 2026-12-17.
 */
export const RECONNECT_GRACE_MS = 3000;
/** How long "Conectado de novo." stays on screen after a reconnection. */
export const RECONNECTED_NOTICE_MS = 3000;
