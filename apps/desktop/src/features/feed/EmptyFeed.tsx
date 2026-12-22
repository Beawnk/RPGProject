import { BookPlus, UserPlus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { InviteDialog } from "@/features/invite/InviteDialog";
import { strings } from "@/strings";

const s = strings.feed;

type EmptyFeedProps =
	/** A table with no session yet (Phase 2 D-15: a new table starts without a chapter). */
	| {
			variant: "noChapter";
			role: "gm";
			tableId: string;
			tableName: string;
			/** Opens D4 (owned by the table screen, so it survives this state going away). */
			onOpenChapter: () => void;
	  }
	| { variant: "noChapter"; role: "player" }
	/** The current session is open and has no story message yet. */
	| { variant: "chapterOpen"; role: "gm" | "player"; number: number };

/**
 * Phase 2 UI-SPEC "Estados vazios do feed do capítulo", shown below the session's start
 * line. With no session the GM gets "Abrir Sessão 1" (D4) and the shortcut to D1 Convidar; the
 * player learns that the story starts when the GM opens it.
 */
export function EmptyFeed(props: EmptyFeedProps) {
	const title =
		props.variant === "chapterOpen"
			? s.chapterOpenTitle(props.number)
			: props.role === "gm"
				? s.noChapterGmTitle
				: s.noChapterPlayerTitle;
	const body =
		props.variant === "chapterOpen"
			? props.role === "gm"
				? s.chapterOpenGmBody
				: s.chapterOpenPlayerBody
			: props.role === "gm"
				? s.noChapterGmBody
				: s.noChapterPlayerBody;
	return (
		<section className="flex flex-col items-center gap-4 py-12 text-center">
			<h2 className="text-xl font-semibold">{title}</h2>
			<p className="max-w-[480px] text-muted-foreground">{body}</p>
			{props.variant === "noChapter" && props.role === "gm" && (
				<div className="flex flex-wrap justify-center gap-2">
					<Button onClick={props.onOpenChapter}>
						<BookPlus aria-hidden="true" />
						{strings.chapters.open(1)}
					</Button>
					<InviteShortcut tableId={props.tableId} tableName={props.tableName} />
				</div>
			)}
		</section>
	);
}

function InviteShortcut({ tableId, tableName }: { tableId: string; tableName: string }) {
	const [open, setOpen] = useState(false);
	return (
		<>
			<Button variant="outline" onClick={() => setOpen(true)}>
				<UserPlus aria-hidden="true" />
				{s.inviteShortcut}
			</Button>
			<InviteDialog tableId={tableId} tableName={tableName} open={open} onOpenChange={setOpen} />
		</>
	);
}
