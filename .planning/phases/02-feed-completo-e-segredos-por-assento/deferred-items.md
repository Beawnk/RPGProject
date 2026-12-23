# Deferred items, Phase 2

Found while executing a plan, outside its scope, not fixed.

## Rate-limit tests fail when the suite crosses the turn of a minute (found in 02-08)

- **What:** now and then `npx vitest run` fails in a server test that expects the 61st (or 31st) request to be 429 and gets 200 or 201. Seen in `apps/server/test/ws.test.ts`, "limits renames and table creation with the same per-device budget". It also happened before any change of 02-08 (3 tests in 3 files, output not kept, so which ones is not known).
- **Why:** Miniflare's rate limiter counts in windows aligned to the wall clock (`epoch = Math.floor(Date.now() / period)`). A test that crosses `:00` starts counting again. Both failing runs crossed a minute (12:45:37 and 12:58:35, 27 s each).
- **Not a product bug:** production uses Cloudflare's own limiter.
- **Way out, if it bothers:** a helper that waits for the next minute when less than about 10 s are left, called at the start of those tests. CI can hit this too.

## `prettier --check .` reports the shadcn components (found in 02-10)

- **What:** the 19 files of `apps/desktop/src/components/ui` are in the style shadcn ships (two spaces, no semicolons), so `npx prettier --check .` never passes for the whole repository. Everything else does.
- **Watch out:** `prettier --write` on a whole folder rewrites them (1073 lines changed) and hides the real change of a commit.
- **Way out, if it bothers:** add `apps/desktop/src/components/ui/` to `.prettierignore`, or format them once in a commit of their own.
