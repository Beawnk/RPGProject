# Deferred items: Phase 02.1

Found while executing the plans of this phase, not caused by them, not fixed.

| Found in | Item | Detail |
|----------|------|--------|
| 02.1-01 | Rate limit tests can fail when the minute turns | `apps/server/test/edits.test.ts`, "shares the message budget of 60 per minute per device", failed once in this plan (404 where 429 was expected) and passed in every other run. The limiter of miniflare counts in fixed windows of the clock (`Math.floor(Date.now() / period)`), so 61 requests that cross the turn of a minute are split between two windows. The other tests of the same kind (messages, ws, me) have the same weakness. Run again before looking for a bug. |
