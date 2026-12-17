# Deferred items (Phase 01)

Out-of-scope findings logged during plan execution. Not fixed by the plan that found them.

| Found in | Item | Why deferred |
|----------|------|--------------|
| 01-04 | `apps/desktop/src/components/ui/sheet.tsx` still has the English screen-reader label `<span className="sr-only">Close</span>` (PLAT-06). `dialog.tsx` was fixed in 01-04 (`strings.common.close`, "Fechar"). | Sheet is not used yet; the plan that first uses it (participants Sheet) should apply the same fix. **Resolved in 01-10** (`strings.common.close`) |
| 01-04 | `apps/desktop/src/strings.test.ts` is not Prettier-formatted (`prettier --list-different` flags it). Pre-existing, untouched by 01-04. | Unrelated file; a `npm run format` pass in any later plan fixes it. **Resolved in 01-10** (formatted) |
| 01-10 | The shadcn copies in `apps/desktop/src/components/ui/` are not Prettier-formatted (no semicolons, shadcn style); `prettier --list-different` lists all 15. A blanket `prettier --write apps/desktop/src` reformats them. | Vendored copies; reformatting them is a separate decision (they could also go into `.prettierignore`) |
