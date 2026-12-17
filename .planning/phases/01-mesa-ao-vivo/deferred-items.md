# Deferred items (Phase 01)

Out-of-scope findings logged during plan execution. Not fixed by the plan that found them.

| Found in | Item | Why deferred |
|----------|------|--------------|
| 01-04 | `apps/desktop/src/components/ui/sheet.tsx` still has the English screen-reader label `<span className="sr-only">Close</span>` (PLAT-06). `dialog.tsx` was fixed in 01-04 (`strings.common.close`, "Fechar"). | Sheet is not used yet; the plan that first uses it (participants Sheet) should apply the same fix |
| 01-04 | `apps/desktop/src/strings.test.ts` is not Prettier-formatted (`prettier --list-different` flags it). Pre-existing, untouched by 01-04. | Unrelated file; a `npm run format` pass in any later plan fixes it |
