/**
 * The tabs of the table screen (the table's column and the GM's story): the active one has a pill
 * in the frame color behind it and its text at full strength, never the accent. The pill is the
 * `after:` element that drew the underline in `components/ui/tabs.tsx`, so each bar places it
 * with the same variants used there.
 */
export const TAB_TRIGGER =
	"isolate h-full gap-1 text-muted-foreground focus-visible:-outline-offset-2 data-[state=active]:text-foreground after:-z-10 after:rounded-(--radius-control) after:bg-frame";
