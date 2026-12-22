import {
	MAX_CHAPTER_TITLE_CHARS,
	newClientCmdId,
	nextChapterNumber,
	openChapterOf,
} from "@rpg/core";
import { Loader2, TriangleAlert } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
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
import { STORY_COMPOSER_ID } from "@/features/composer/ids";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { openNextChapter } from "@/store/tableSlice";
import { strings } from "@/strings";
import { chapterName } from "./labels";

const s = strings.chapters;
const fillRandom = (bytes: Uint8Array<ArrayBuffer>) => crypto.getRandomValues(bytes);

interface OpenChapterDialogProps {
	tableId: string;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	/** Closed without opening a session: puts the focus back on what opened the dialog. */
	onCancelled?: () => void;
}

/**
 * D4 Abrir a Sessão {n} (Phase 2 UI-SPEC): one optional title (at most 60 characters). With a
 * session open (only from the list), it is also the confirmation that this one closes for good
 * (Phase 2 D-16). After a success the focus goes to the story composer.
 */
export function OpenChapterDialog({
	tableId,
	open,
	onOpenChange,
	onCancelled,
}: OpenChapterDialogProps) {
	const openedRef = useRef(false);
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent
				className="max-w-[480px] p-6 sm:max-w-[480px]"
				aria-describedby={undefined}
				onOpenAutoFocus={() => {
					openedRef.current = false;
				}}
				onCloseAutoFocus={(event) => {
					event.preventDefault();
					if (!openedRef.current) return onCancelled?.();
					// The session is open: the next thing the GM does is write in it.
					document.getElementById(STORY_COMPOSER_ID)?.focus();
				}}
			>
				{/* Mounted only while open: each opening starts clean, with its own clientCmdId. */}
				<OpenChapterBody
					tableId={tableId}
					onOpened={() => {
						openedRef.current = true;
						onOpenChange(false);
					}}
					onCancel={() => onOpenChange(false)}
				/>
			</DialogContent>
		</Dialog>
	);
}

function OpenChapterBody({
	tableId,
	onOpened,
	onCancel,
}: {
	tableId: string;
	onOpened: () => void;
	onCancel: () => void;
}) {
	const dispatch = useAppDispatch();
	const chapters = useAppSelector((state) => state.table.feed.chapters);
	/** As the sessions were when the dialog opened: what it says never changes under the reader. */
	const [{ number, closing }] = useState(() => ({
		number: nextChapterNumber(chapters),
		closing: openChapterOf(chapters),
	}));
	const inputId = useId();
	const helperId = useId();
	const warningId = useId();
	const [title, setTitle] = useState("");
	const [pending, setPending] = useState(false);
	const [failed, setFailed] = useState(false);
	/** One id per opening of D4: "try again" reuses it, so the server never opens two sessions. */
	const clientCmdId = useRef(newClientCmdId(fillRandom));

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (pending) return;
		setFailed(false);
		setPending(true);
		try {
			await dispatch(
				openNextChapter({ tableId, title, clientCmdId: clientCmdId.current }),
			).unwrap();
			onOpened();
		} catch {
			// The typed title stays; trying again sends the same clientCmdId.
			setFailed(true);
		} finally {
			setPending(false);
		}
	}

	return (
		<form className="flex flex-col gap-6" noValidate onSubmit={handleSubmit}>
			<DialogHeader>
				<DialogTitle className="text-xl font-semibold">
					{closing ? s.closingDialogTitle(number) : s.dialogTitle(number)}
				</DialogTitle>
			</DialogHeader>
			{closing && (
				<p
					id={warningId}
					className="flex items-start gap-2 rounded-lg bg-warning-surface p-4 text-sm text-warning-foreground"
				>
					<TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
					<span className="min-w-0 wrap-anywhere">{s.closingWarning(chapterName(closing))}</span>
				</p>
			)}
			<div className="flex flex-col gap-2">
				<Label htmlFor={inputId}>{s.titleLabel}</Label>
				<Input
					id={inputId}
					className="h-11"
					maxLength={MAX_CHAPTER_TITLE_CHARS}
					placeholder={s.titlePlaceholder}
					aria-describedby={closing ? `${warningId} ${helperId}` : helperId}
					value={title}
					onChange={(e) => setTitle(e.target.value)}
				/>
				<p id={helperId} className="text-sm text-muted-foreground">
					{s.titleHelper(number)}
				</p>
			</div>
			{failed && (
				<p role="alert" className="text-sm text-destructive">
					{s.openError}
				</p>
			)}
			<DialogFooter className="gap-2">
				<Button type="button" variant="outline" onClick={onCancel}>
					{closing ? s.stay(closing.number) : s.cancel}
				</Button>
				<Button type="submit" disabled={pending}>
					{pending ? (
						<>
							<Loader2 className="animate-spin" aria-hidden="true" />
							{s.opening}
						</>
					) : closing ? (
						s.closeAndOpen(number)
					) : (
						s.open(number)
					)}
				</Button>
			</DialogFooter>
		</form>
	);
}
