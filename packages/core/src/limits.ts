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
