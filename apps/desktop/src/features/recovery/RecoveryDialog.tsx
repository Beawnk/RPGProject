import { formatInviteCode, type ActiveInvite } from "@rpg/core";
import { Info, Loader2, RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { CopyButton } from "@/features/invite/CopyButton";
import { createRecovery, getRecovery } from "@/services/api";
import { strings } from "@/strings";

const s = strings.recovery;

interface RecoveryDialogProps {
	tableId: string;
	/** The player's seat the code gives back, and its name. */
	seatId: string;
	name: string;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	/** Puts the focus back on what opened the dialog (a menu item, already gone by then). */
	onClosed: () => void;
}

/**
 * D3 Código de recuperação (ACCS-05, UI-SPEC): the GM makes the code that gives one player their
 * seat back on another device, and copies it. Only the GM opens it; the server checks again.
 */
export function RecoveryDialog({
	tableId,
	seatId,
	name,
	open,
	onOpenChange,
	onClosed,
}: RecoveryDialogProps) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent
				className="max-w-[480px] p-6 sm:max-w-[480px]"
				onCloseAutoFocus={(event) => {
					event.preventDefault();
					onClosed();
				}}
			>
				{/* Mounted only while open, so each opening reads the code again. */}
				<RecoveryDialogBody tableId={tableId} seatId={seatId} name={name} />
			</DialogContent>
		</Dialog>
	);
}

function RecoveryDialogBody({
	tableId,
	seatId,
	name,
}: Pick<RecoveryDialogProps, "tableId" | "seatId" | "name">) {
	const [recovery, setRecovery] = useState<ActiveInvite | null>(null);
	const [loading, setLoading] = useState(true);
	const [pending, setPending] = useState(false);
	const [failed, setFailed] = useState(false);
	/**
	 * The code could not be read. The dialog then offers only "Tentar de novo", never "Gerar
	 * código", which would silently replace a code the person may be about to type.
	 */
	const [loadFailed, setLoadFailed] = useState(false);
	const [loadAttempt, setLoadAttempt] = useState(0);

	useEffect(() => {
		let active = true;
		getRecovery(tableId, seatId)
			.then((loaded) => {
				if (active) setRecovery(loaded.recovery);
			})
			.catch(() => {
				if (active) setLoadFailed(true);
			})
			.finally(() => {
				if (active) setLoading(false);
			});
		return () => {
			active = false;
		};
	}, [tableId, seatId, loadAttempt]);

	function reload() {
		setLoading(true);
		setLoadFailed(false);
		setLoadAttempt((attempt) => attempt + 1);
	}

	async function handleGenerate() {
		if (pending) return;
		setPending(true);
		setFailed(false);
		try {
			setRecovery(await createRecovery(tableId, seatId));
		} catch {
			setFailed(true);
		} finally {
			setPending(false);
		}
	}

	return (
		<>
			<DialogHeader>
				<DialogTitle className="text-xl font-semibold wrap-anywhere">
					{s.titleBefore}
					<bdi>{name}</bdi>
				</DialogTitle>
				<DialogDescription className="wrap-anywhere">
					{s.introBefore}
					<bdi>{name}</bdi>
					{s.introMiddle}
					<bdi>{name}</bdi>
					{s.introAfter}
				</DialogDescription>
			</DialogHeader>

			<p className="flex gap-1 text-sm text-muted-foreground">
				<Info className="size-4 shrink-0 translate-y-0.5" aria-hidden="true" />
				<span className="min-w-0 wrap-anywhere">
					{s.warningBefore}
					<bdi>{name}</bdi>
					{s.warningAfter}
				</span>
			</p>

			{loading ? (
				<Skeleton className="h-24 w-full" />
			) : loadFailed ? (
				<div className="flex flex-col items-start gap-3">
					<p role="alert" className="text-sm text-destructive">
						{s.loadError}
					</p>
					<Button variant="outline" className="h-11" onClick={reload}>
						<RefreshCw aria-hidden="true" />
						{s.retryLoad}
					</Button>
				</div>
			) : recovery ? (
				<ActiveCode code={formatInviteCode(recovery.code)} />
			) : (
				<Button className="h-11 w-full" disabled={pending} onClick={() => void handleGenerate()}>
					{pending ? (
						<>
							<Loader2 className="animate-spin" aria-hidden="true" />
							{s.generating}
						</>
					) : (
						s.generate
					)}
				</Button>
			)}

			{failed && (
				<p role="alert" className="text-sm text-destructive">
					{s.updateError}
				</p>
			)}
		</>
	);
}

/** The code, large, and the button that copies it. */
function ActiveCode({ code }: { code: string }) {
	const codeRef = useRef<HTMLParagraphElement>(null);
	const [copyFailed, setCopyFailed] = useState(false);

	/** Clipboard refused: select the code, so Ctrl+C copies it (as in D1). */
	function selectCode() {
		if (codeRef.current) window.getSelection()?.selectAllChildren(codeRef.current);
		setCopyFailed(true);
	}

	return (
		<div className="flex flex-col gap-2">
			<p className="text-sm font-semibold">{s.codeLabel}</p>
			<div className="flex items-center gap-2">
				<p
					ref={codeRef}
					className="min-w-0 flex-1 rounded-lg bg-secondary p-4 text-center font-mono text-2xl font-semibold tracking-widest"
				>
					{code}
				</p>
				<CopyButton
					text={code}
					label={s.copyCode}
					className="h-11"
					onFallback={selectCode}
					onCopied={() => setCopyFailed(false)}
				/>
			</div>
			{copyFailed && (
				<p role="alert" className="text-sm text-destructive">
					{strings.invite.copyFallback}
				</p>
			)}
		</div>
	);
}
