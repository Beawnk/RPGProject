import { MAX_CHAPTER_TITLE_CHARS, type Chapter } from "@rpg/core";
import { Loader2 } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { renameChapter } from "@/services/api";
import { useAppDispatch } from "@/store/hooks";
import { chaptersUpdated } from "@/store/tableSlice";
import { strings } from "@/strings";

const s = strings.chapterTitle;

interface ChapterTitleDialogProps {
	tableId: string;
	/** The session, as it was when the dialog opened. */
	chapter: Chapter;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	/** Puts the focus back: the row that opened the dialog is gone with its list. */
	onClosed: () => void;
}

/**
 * D5 Título da sessão (Phase 2 D-14, D-35): the GM changes the title of any session, open or
 * closed. An empty field leaves only "Sessão {n}".
 */
export function ChapterTitleDialog({
	tableId,
	chapter,
	open,
	onOpenChange,
	onClosed,
}: ChapterTitleDialogProps) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent
				className="max-w-[480px] p-6 sm:max-w-[480px]"
				aria-describedby={undefined}
				onCloseAutoFocus={(event) => {
					event.preventDefault();
					onClosed();
				}}
			>
				{/* Mounted only while open: each opening starts from the session's title. */}
				<ChapterTitleBody tableId={tableId} chapter={chapter} onClose={() => onOpenChange(false)} />
			</DialogContent>
		</Dialog>
	);
}

function ChapterTitleBody({
	tableId,
	chapter,
	onClose,
}: {
	tableId: string;
	chapter: Chapter;
	onClose: () => void;
}) {
	const dispatch = useAppDispatch();
	const inputId = useId();
	const helperId = useId();
	const [title, setTitle] = useState(chapter.title ?? "");
	const [pending, setPending] = useState(false);
	const [failed, setFailed] = useState(false);

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (pending) return;
		setFailed(false);
		setPending(true);
		try {
			const chapters = await renameChapter(tableId, chapter.number, title);
			dispatch(chaptersUpdated({ tableId, chapters }));
			onClose();
		} catch {
			// The typed title stays, for another try.
			setFailed(true);
		} finally {
			setPending(false);
		}
	}

	return (
		<form className="flex flex-col gap-6" noValidate onSubmit={handleSubmit}>
			<DialogHeader>
				<DialogTitle className="text-xl font-semibold">{s.dialogTitle(chapter.number)}</DialogTitle>
			</DialogHeader>
			<div className="flex flex-col gap-2">
				<Label htmlFor={inputId}>{s.label}</Label>
				<Input
					id={inputId}
					className="h-11"
					maxLength={MAX_CHAPTER_TITLE_CHARS}
					aria-describedby={helperId}
					value={title}
					onChange={(e) => setTitle(e.target.value)}
				/>
				<p id={helperId} className="text-sm text-muted-foreground">
					{s.helper(chapter.number)}
				</p>
			</div>
			{failed && (
				<p role="alert" className="text-sm text-destructive">
					{s.saveError}
				</p>
			)}
			<DialogFooter className="gap-2">
				<Button type="button" variant="outline" onClick={onClose}>
					{s.keep}
				</Button>
				<Button type="submit" disabled={pending}>
					{pending ? (
						<>
							<Loader2 className="animate-spin" aria-hidden="true" />
							{s.saving}
						</>
					) : (
						s.save
					)}
				</Button>
			</DialogFooter>
		</form>
	);
}
