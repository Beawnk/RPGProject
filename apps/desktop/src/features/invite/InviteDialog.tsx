import { MAX_PLAYERS, formatInviteCode, type ActiveInvite, type InviteState } from "@rpg/core";
import { Ban, Clock, Loader2, RefreshCw, Users } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { formatDayMonth, formatTime } from "@/lib/format";
import { createInvite, getInvite, revokeInvite } from "@/services/api";
import { strings } from "@/strings";
import { ConfirmInviteAction } from "./ConfirmInviteAction";
import { CopyButton } from "./CopyButton";
import { inviteLink } from "./link";

const s = strings.invite;

interface InviteDialogProps {
	tableId: string;
	/** Goes into the copied invite message ("Entra na minha mesa de RPG "{mesa}"!…"). */
	tableName: string;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

/**
 * D1 Convidar (UI-SPEC): generate, copy (code, link, ready message), regenerate and revoke the
 * table's invite, with validity and seats taken. Only the GM opens it.
 */
export function InviteDialog({ tableId, tableName, open, onOpenChange }: InviteDialogProps) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-w-[480px] p-6 sm:max-w-[480px]">
				{/* Radix mounts the content only while open, so each opening reads the invite again. */}
				<InviteDialogBody tableId={tableId} tableName={tableName} />
			</DialogContent>
		</Dialog>
	);
}

/** Which copy fell back to manual selection (its text is selected, the Ctrl+C hint shows). */
type CopyFallback = "code" | "link" | "message" | null;

function InviteDialogBody({ tableId, tableName }: { tableId: string; tableName: string }) {
	const [state, setState] = useState<InviteState | null>(null);
	const [loading, setLoading] = useState(true);
	const [pending, setPending] = useState(false);
	const [error, setError] = useState<string | null>(null);
	/**
	 * WR-54: the invite state could not be read. The dialog then offers only "Tentar de novo",
	 * never "Gerar convite", which would silently replace a code the group already has.
	 */
	const [loadFailed, setLoadFailed] = useState(false);
	const [loadAttempt, setLoadAttempt] = useState(0);

	useEffect(() => {
		let active = true;
		getInvite(tableId)
			.then((loaded) => {
				if (active) setState(loaded);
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
	}, [tableId, loadAttempt]);

	function reload() {
		setLoading(true);
		setLoadFailed(false);
		setError(null);
		setLoadAttempt((attempt) => attempt + 1);
	}

	/**
	 * D-18, D-19: "Gerar convite" and "Gerar código novo" (the server revokes the old code in
	 * the same transaction). On failure the previous state stays on screen with the error.
	 */
	async function handleGenerate() {
		if (pending) return;
		setPending(true);
		setError(null);
		try {
			const invite = await createInvite(tableId);
			setState((previous) => ({
				invite,
				lastExpiredAt: null,
				playerCount: previous?.playerCount ?? 0,
			}));
		} catch {
			setError(s.updateError);
		} finally {
			setPending(false);
		}
	}

	/** D-18: on failure the previous invite stays on screen with the error above the footer. */
	async function handleRevoke() {
		if (pending) return;
		setPending(true);
		setError(null);
		try {
			await revokeInvite(tableId);
			setState((previous) => ({
				invite: null,
				lastExpiredAt: null,
				playerCount: previous?.playerCount ?? 0,
			}));
		} catch {
			setError(s.updateError);
		} finally {
			setPending(false);
		}
	}

	const invite = state?.invite ?? null;
	const lastExpiredAt = state?.lastExpiredAt ?? null;

	return (
		<>
			<DialogHeader>
				<DialogTitle className="text-xl font-semibold">{s.title}</DialogTitle>
				{!invite && !loading && !loadFailed && lastExpiredAt !== null && (
					<p className="text-sm text-muted-foreground">
						{s.lastExpired(formatDayMonth(lastExpiredAt))}
					</p>
				)}
				{!invite && !loading && !loadFailed && <DialogDescription>{s.intro}</DialogDescription>}
			</DialogHeader>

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
			) : invite ? (
				// Keyed by code: a new code starts with fresh copy feedback and no fallback hint.
				<ActiveInviteView
					key={invite.code}
					invite={invite}
					tableName={tableName}
					playerCount={state?.playerCount ?? 0}
				/>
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

			{error && (
				<p role="alert" className="text-sm text-destructive">
					{error}
				</p>
			)}

			{invite && !loading && (
				<>
					<Separator />
					<div className="flex flex-wrap items-center justify-between gap-2">
						<ConfirmInviteAction
							title={s.regenerateConfirmTitle}
							body={s.regenerateConfirmBody(formatInviteCode(invite.code))}
							cancelLabel={s.keepCode}
							confirmLabel={s.regenerate}
							variant="primary"
							onConfirm={() => void handleGenerate()}
						>
							<Button variant="outline" className="h-11" disabled={pending}>
								{pending ? (
									<Loader2 className="animate-spin" aria-hidden="true" />
								) : (
									<RefreshCw aria-hidden="true" />
								)}
								{s.regenerate}
							</Button>
						</ConfirmInviteAction>
						<ConfirmInviteAction
							title={s.revokeConfirmTitle}
							body={s.revokeConfirmBody(formatInviteCode(invite.code))}
							cancelLabel={s.keepInvite}
							confirmLabel={s.revoke}
							variant="destructive"
							onConfirm={() => void handleRevoke()}
						>
							<Button
								variant="ghost"
								className="h-11 text-destructive hover:text-destructive"
								disabled={pending}
							>
								<Ban aria-hidden="true" />
								{s.revoke}
							</Button>
						</ConfirmInviteAction>
					</div>
				</>
			)}
		</>
	);
}

interface ActiveInviteViewProps {
	invite: ActiveInvite;
	tableName: string;
	playerCount: number;
}

function ActiveInviteView({ invite, tableName, playerCount }: ActiveInviteViewProps) {
	const linkId = useId();
	const codeRef = useRef<HTMLParagraphElement>(null);
	const linkRef = useRef<HTMLInputElement>(null);
	const [fallback, setFallback] = useState<CopyFallback>(null);

	const code = formatInviteCode(invite.code);
	const link = inviteLink(invite.code);
	const message = s.message({ tableName, link, code, date: formatDayMonth(invite.expiresAt) });
	const full = playerCount >= MAX_PLAYERS;

	/** Clipboard refused (A2): select the code block so Ctrl+C copies it. */
	function selectCode() {
		const element = codeRef.current;
		const selection = window.getSelection();
		if (!element || !selection) return;
		const range = document.createRange();
		range.selectNodeContents(element);
		selection.removeAllRanges();
		selection.addRange(range);
		setFallback("code");
	}

	function selectLink() {
		linkRef.current?.focus();
		linkRef.current?.select();
		setFallback("link");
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

			<div className="flex flex-col gap-2">
				<Label htmlFor={linkId}>{s.linkLabel}</Label>
				<div className="flex items-center gap-2">
					<Input
						ref={linkRef}
						id={linkId}
						readOnly
						className="h-11 min-w-0 flex-1"
						value={link}
						onFocus={(e) => e.currentTarget.select()}
					/>
					<CopyButton
						text={link}
						label={s.copyLink}
						className="h-11"
						onFallback={selectLink}
						onCopied={clearFallback}
					/>
				</div>
			</div>

			<CopyButton
				text={message}
				label={s.copyMessage}
				variant="secondary"
				className="h-11 w-full"
				onFallback={() => setFallback("message")}
				onCopied={clearFallback}
			/>

			{fallback === "message" && (
				<Textarea
					readOnly
					aria-label={s.copyMessage}
					value={message}
					ref={(element) => {
						element?.focus();
						element?.select();
					}}
				/>
			)}

			{fallback && (
				<p role="alert" className="text-sm text-destructive">
					{s.copyFallback}
				</p>
			)}

			<p className="flex items-center gap-1 text-sm text-muted-foreground">
				<Clock className="size-4 shrink-0" aria-hidden="true" />
				{s.validUntil(formatDayMonth(invite.expiresAt), formatTime(invite.expiresAt))}
			</p>
			<p className="flex items-center gap-1 text-sm text-muted-foreground">
				<Users className="size-4 shrink-0" aria-hidden="true" />
				{full ? s.seatsFull : s.seats(playerCount, MAX_PLAYERS)}
			</p>
		</div>
	);
}
