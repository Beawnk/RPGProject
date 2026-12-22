import { Loader2 } from "lucide-react";
import { useState } from "react";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { SendError } from "@/features/composer/SendError";
import { closeChapter } from "@/services/api";
import { useAppDispatch } from "@/store/hooks";
import { chaptersUpdated } from "@/store/tableSlice";
import { strings } from "@/strings";

const s = strings.chapters;

interface CloseChapterDialogProps {
	tableId: string;
	/** The session to close. */
	number: number;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	/** Puts the focus back on what opened the dialog (a menu item, already gone by then). */
	onClosed: () => void;
}

/**
 * "Encerrar a Sessão {n}?" (Phase 2 UI-SPEC M1): red button, calm copy, because "Reabrir" undoes
 * it (Phase 2 D-16). Controlled, since the menu item that opens it unmounts with the menu.
 */
export function CloseChapterDialog({
	tableId,
	number,
	open,
	onOpenChange,
	onClosed,
}: CloseChapterDialogProps) {
	return (
		<AlertDialog open={open} onOpenChange={onOpenChange}>
			<AlertDialogContent
				onCloseAutoFocus={(event) => {
					event.preventDefault();
					onClosed();
				}}
			>
				{/* Mounted only while open: each opening starts without an old error. */}
				<CloseChapterBody tableId={tableId} number={number} onDone={() => onOpenChange(false)} />
			</AlertDialogContent>
		</AlertDialog>
	);
}

function CloseChapterBody({
	tableId,
	number,
	onDone,
}: {
	tableId: string;
	number: number;
	onDone: () => void;
}) {
	const dispatch = useAppDispatch();
	const [pending, setPending] = useState(false);
	const [failed, setFailed] = useState(false);

	async function close() {
		if (pending) return;
		setFailed(false);
		setPending(true);
		try {
			const chapters = await closeChapter(tableId, number);
			dispatch(chaptersUpdated({ tableId, chapters }));
			onDone();
		} catch {
			setFailed(true);
		} finally {
			setPending(false);
		}
	}

	return (
		<>
			<AlertDialogHeader>
				<AlertDialogTitle>{s.closeTitle(number)}</AlertDialogTitle>
				<AlertDialogDescription>{s.closeBody}</AlertDialogDescription>
			</AlertDialogHeader>
			{failed && (
				<SendError error={s.changeError} disabled={pending} onRetry={() => void close()} />
			)}
			<AlertDialogFooter>
				<AlertDialogCancel className="h-11">{s.keepOpen}</AlertDialogCancel>
				<AlertDialogAction
					className="h-11 bg-destructive-strong text-destructive-strong-foreground hover:bg-destructive-strong/90"
					disabled={pending}
					onClick={(event) => {
						// Radix would close the dialog now; it stays until the server answers.
						event.preventDefault();
						void close();
					}}
				>
					{pending && <Loader2 className="animate-spin" aria-hidden="true" />}
					{s.confirmClose}
				</AlertDialogAction>
			</AlertDialogFooter>
		</>
	);
}
