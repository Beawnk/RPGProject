# Phase 2.2: deferred items

Found while executing, out of the scope of the plan that found them.

| Found in | What | Detail |
|----------|------|--------|
| 02.2-02 | At 360px the story opens a few pixels above the end | `useFeedScroll` goes to the end once per new row, and the composer's hint and placeholder change after that, when the socket opens. 22px short before 02.2-02, 2px short after it (measured with a probe in `ui-measure.mjs`). The behavior is older than the phase. |
| 02.2-02 | Two or three Tab stops in the table draw no outline | The tab panel of the feed (`TabsContent` has `outline-none`) and the scrolling boxes it holds. Not controls; they had no outline before either. |
| 02.2-02 | Rows of "Minhas mesas" and the close button of dialog and sheet still draw their own focus ring | Orange and visible, but not the 2px outline of the base layer (`TablesScreen.tsx`, `dialog.tsx`, `sheet.tsx`). Their new look belongs to later plans of the phase. **Resolved in 02.2-03** (`2beb713`, `5c66664`). |
| 02.2-02 | `ui-measure.mjs ornaments` can pass with no ornament painted | It passes when the two photos differ, and the browser's rendering noise (a few pixels, seen on `tables` at 360px) can make two equal screens differ. `themes` was fixed for this; `ornaments` was not changed. |
| 02.2-07 | `prettier --check apps/desktop/src` warns on 19 files | All in `components/ui`, none touched by 02.2-07; `--end-of-line auto` does not clear them. `npm run lint` (ESLint) does not run Prettier, so nothing fails. |
| 02.2-09 | Leaving the end of a full feed draws the whole list again in one task | With 150 messages, about 25 ms on the author's computer and 380 to 550 ms with the processor limited 6 times, with the ornaments on or off. A scroll that starts 600px above the end does not have it (`ui-measure.mjs perf` and a probe). Likely cause, not proven: `atBottom` in `useFeedScroll` is state of the component that draws every row. **Resolved in 02.1-08**: that was the cause; the rows are now a `memo` component (`02.1-performance.json`). |
| Prints, 2026-12-27 | A faint strip of the glow of the active GM tab shows above the open list of sessions | The list covers the tab, but the glow goes up to 24px over the header (`overflow-clip-margin` of the `<main>` in `TableScreen.tsx`). Seen in `docs/prints/sessoes.png`. |
