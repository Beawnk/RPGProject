import { formatInviteCode, type ActiveInvite } from "@rpg/core";
import { Ban, Clock, Info, Loader2, RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmInviteAction } from "@/features/invite/ConfirmInviteAction";
import { CopyButton } from "@/features/invite/CopyButton";
import { inviteLink } from "@/features/invite/link";
import { formatDayMonth, formatTime } from "@/lib/format";
import { createRecovery, getRecovery, revokeRecovery } from "@/services/api";
import { strings } from "@/strings";

const s = strings.recovery;

interface RecoveryDialogProps {
	tableId: string;
	/** Goes into the copied message ("…devolve seu lugar na mesa "{mesa}"…"). */
	tableName: string;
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
 * seat back on another device, copies it or the ready message, and cancels it. Only the GM opens
 * it; the server checks again.
 */
export function RecoveryDialog({
	tableId,
	tableName,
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
				<RecoveryDialogBody tableId={tableId} tableName={tableName} seatId={seatId} name={name} />
			</DialogContent>
		</Dialog>
	);
}

function RecoveryDialogBody({
	tableId,
	tableName,
	seatId,
	name,
}: Pick<RecoveryDialogProps, "tableId" | "tableName" | "seatId" | "name">) {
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

	/** On failure the code stays on screen with the error: it may still be good. */
	async function handleCancel() {
		if (pending) return;
		setPending(true);
		setFailed(false);
		try {
			// "Nothing was active" means the code is already gone: the same state on screen.
			await revokeRecovery(tableId, seatId);
			setRecovery(null);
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
				{/* With a code on screen, its validity is what describes the dialog. */}
				{!recovery && (
					<DialogDescription className="wrap-anywhere">
						{s.introBefore}
						<bdi>{name}</bdi>
						{s.introMiddle}
						<bdi>{name}</bdi>
						{s.introAfter}
					</DialogDescription>
				)}
			</DialogHeader>

			{!recovery && (
				<p className="flex gap-1 text-sm text-muted-foreground">
					<Info className="size-4 shrink-0 translate-y-0.5" aria-hidden="true" />
					<span className="min-w-0 wrap-anywhere">
						{s.warningBefore}
						<bdi>{name}</bdi>
						{s.warningAfter}
					</span>
				</p>
			)}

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
				// Keyed by code: a new code starts with fresh copy feedback and no fallback hint.
				<ActiveCode key={recovery.code} recovery={recovery} name={name} tableName={tableName} />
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

			{recovery && (
				<>
					<Separator />
					<div className="flex justify-end">
						<ConfirmInviteAction
							title={
								<span className="wrap-anywhere">
									{s.cancelTitleBefore}
									<bdi>{name}</bdi>
									{s.cancelTitleAfter}
								</span>
							}
							body={
								<span className="wrap-anywhere">
									{s.cancelBodyBefore(formatInviteCode(recovery.code))}
									<bdi>{name}</bdi>
									{s.cancelBodyAfter}
								</span>
							}
							cancelLabel={s.keepCode}
							confirmLabel={s.cancel}
							variant="destructive"
							onConfirm={() => void handleCancel()}
						>
							<Button
								variant="ghost"
								className="h-11 text-destructive hover:text-destructive"
								disabled={pending}
							>
								{pending ? (
									<Loader2 className="animate-spin" aria-hidden="true" />
								) : (
									<Ban aria-hidden="true" />
								)}
								{s.cancel}
							</Button>
						</ConfirmInviteAction>
					</div>
				</>
			)}
		</>
	);
}

/** Which copy fell back to manual selection (its text is selected, the Ctrl+C hint shows). */
type CopyFallback = "code" | "message" | null;

interface ActiveCodeProps {
	recovery: ActiveInvite;
	name: string;
	tableName: string;
}

/** The code, large, the two copies and until when it works. */
function ActiveCode({ recovery, name, tableName }: ActiveCodeProps) {
	const codeRef = useRef<HTMLParagraphElement>(null);
	const [fallback, setFallback] = useState<CopyFallback>(null);

	const code = formatInviteCode(recovery.code);
	const date = formatDayMonth(recovery.expiresAt);
	const time = formatTime(recovery.expiresAt);
	const message = s.message({
		name,
		link: inviteLink(recovery.code),
		code,
		tableName,
		date,
		time,
	});

	/** Clipboard refused: select the code, so Ctrl+C copies it (as in D1). */
	function selectCode() {
		if (codeRef.current) window.getSelection()?.selectAllChildren(codeRef.current);
		setFallback("code");
	}

	const clearFallback = () => setFallback(null);

	return (
		<div className="flex flex-col gap-4">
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
						onCopied={clearFallback}
					/>
				</div>
			</div>

			<CopyButton
				text={message}
				label={
					<span className="min-w-0 truncate">
						{s.copyMessageBefore}
						<bdi>{name}</bdi>
					</span>
				}
				variant="secondary"
				className="h-11 w-full"
				onFallback={() => setFallback("message")}
				onCopied={clearFallback}
			/>

			{fallback === "message" && (
				<Textarea
					readOnly
					aria-label={s.copyMessageName(name)}
					value={message}
					ref={(element) => {
						element?.focus();
						element?.select();
					}}
				/>
			)}

			{fallback && (
				<p role="alert" className="text-sm text-destructive">
					{strings.invite.copyFallback}
				</p>
			)}

			<DialogDescription className="flex items-center gap-1">
				<Clock className="size-4 shrink-0" aria-hidden="true" />
				{s.validUntil(date, time)}
			</DialogDescription>
		</div>
	);
}
