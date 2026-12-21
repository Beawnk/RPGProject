import { MAX_CHAPTER_TITLE_CHARS, newClientCmdId } from "@rpg/core";
import { Loader2 } from "lucide-react";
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
import { useAppDispatch } from "@/store/hooks";
import { openNextChapter } from "@/store/tableSlice";
import { strings } from "@/strings";

const s = strings.chapters;
const fillRandom = (bytes: Uint8Array<ArrayBuffer>) => crypto.getRandomValues(bytes);

interface OpenChapterDialogProps {
	tableId: string;
	/** The number the new session gets ("Abrir a Sessão {number}"). */
	number: number;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

/**
 * D4 Abrir a Sessão {n} (Phase 2 UI-SPEC), variant without an open session: one optional title
 * (at most 60 characters), "Voltar sem abrir" and "Abrir Sessão {n}". After a success the focus
 * goes to the story composer.
 */
export function OpenChapterDialog({ tableId, number, open, onOpenChange }: OpenChapterDialogProps) {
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
					if (!openedRef.current) return;
					// The session is open: the next thing the GM does is write in it.
					event.preventDefault();
					document.getElementById(STORY_COMPOSER_ID)?.focus();
				}}
			>
				{/* Mounted only while open: each opening starts clean, with its own clientCmdId. */}
				<OpenChapterBody
					tableId={tableId}
					number={number}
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
	number,
	onOpened,
	onCancel,
}: {
	tableId: string;
	number: number;
	onOpened: () => void;
	onCancel: () => void;
}) {
	const dispatch = useAppDispatch();
	const inputId = useId();
	const helperId = useId();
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
				<DialogTitle className="text-xl font-semibold">{s.dialogTitle(number)}</DialogTitle>
			</DialogHeader>
			<div className="flex flex-col gap-2">
				<Label htmlFor={inputId}>{s.titleLabel}</Label>
				<Input
					id={inputId}
					className="h-11"
					maxLength={MAX_CHAPTER_TITLE_CHARS}
					placeholder={s.titlePlaceholder}
					aria-describedby={helperId}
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
					{s.cancel}
				</Button>
				<Button type="submit" disabled={pending}>
					{pending ? (
						<>
							<Loader2 className="animate-spin" aria-hidden="true" />
							{s.opening}
						</>
					) : (
						s.open(number)
					)}
				</Button>
			</DialogFooter>
		</form>
	);
}
