# Deferred items: Phase 02.1

Found while executing the plans of this phase, not caused by them, not fixed.

| Found in | Item | Detail |
|----------|------|--------|
| 02.1-01 | Rate limit tests can fail when the minute turns | `apps/server/test/edits.test.ts`, "shares the message budget of 60 per minute per device", failed once in this plan (404 where 429 was expected) and passed in every other run. The limiter of miniflare counts in fixed windows of the clock (`Math.floor(Date.now() / period)`), so 61 requests that cross the turn of a minute are split between two windows. The other tests of the same kind (messages, ws, me) have the same weakness. Run again before looking for a bug. |
| 02.1-03 | The feed does not follow the end when the composer grows | With the reader at the end, a composer that gets taller (more lines, more blocks) covers the last messages: `useFeedScroll` scrolls to the end when the events change, not when the list's height does. The one box of before already grew to 12 lines, so it is not new, but blocks make it much more visible (seen in a headless browser at 360x740). |
| 02.1-04 | "+" sits lower than "Enviar" above the limit on a narrow screen | Below 640px, above 8.000 the counter takes a line of its own and "+", which is centred on the whole row, ends up between the two lines (seen at 360x740). It comes from the layout of plan 03. |
| 02.1-04 | "Para:" of the Conversa stays enabled while a message is on its way | The story turns it off (plan 03). In the Conversa, changing the destination during a send that then fails hides the error, since the failure belongs to other content; the text stays in the box. |
