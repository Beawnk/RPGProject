import {
	INVITE_ALPHABET,
	INVITE_CODE_LENGTH,
	displayNameSchema,
	extractInviteCode,
	formatInviteCode,
	isValidInviteCode,
	normalizeName,
	type ErrorCode,
	type CodePreview,
} from "@rpg/core";
import { ArrowLeft, CircleAlert, KeyRound, Loader2, Users } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { NameLine } from "@/features/identity/NameLine";
import { AppMenu } from "@/features/menu/AppMenu";
import { formatDayMonth } from "@/lib/format";
import { ApiError, joinInvite, previewInvite } from "@/services/api";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import {
	ensureDevice,
	ensureDeviceForSeat,
	loadIdentity,
	renameDevice,
} from "@/store/identitySlice";
import { loadMyTables } from "@/store/tablesSlice";
import { errorText, messageForError, strings, type ErrorContext } from "@/strings";

const s = strings.join;

/** Joins the ids of the texts that describe a field (helper and error), skipping empty ones. */
function describedBy(...ids: (string | false | null | undefined)[]): string | undefined {
	const joined = ids.filter(Boolean).join(" ");
	return joined || undefined;
}

/** A character outside the alphabet, or more than 6 symbols: the format error shows right away. */
function hasFormatProblem(code: string): boolean {
	return code.length > INVITE_CODE_LENGTH || [...code].some((ch) => !INVITE_ALPHABET.includes(ch));
}

type PreviewState =
	| { status: "idle" }
	| { status: "loading"; code: string }
	| { status: "ready"; code: string; preview: CodePreview }
	| { status: "failed"; code: string; error: unknown };

/** What the pt-BR error texts may mention: the formatted code, and from the preview the table and date. */
function errorContext(code: string, preview: CodePreview | null): ErrorContext {
	return {
		code: formatInviteCode(code),
		tableName: preview?.tableName,
		date: preview ? formatDayMonth(preview.expiresAt) : undefined,
	};
}

/** The statuses that refuse each kind of code, as the error code the texts map. */
const INVITE_REFUSAL = {
	ok: null,
	expired: "invite_expired",
	revoked: "invite_revoked",
	full: "table_full",
} as const;
const RECOVERY_REFUSAL = {
	ok: null,
	expired: "recovery_expired",
	used: "recovery_used",
	revoked: "recovery_revoked",
} as const;

function refusalOf(preview: CodePreview): ErrorCode | null {
	return preview.kind === "recovery"
		? RECOVERY_REFUSAL[preview.status]
		: INVITE_REFUSAL[preview.status];
}

/** A name inside a sentence of the preview: `bdi` keeps it from moving the words around it. */
function BoldName({ name }: { name: string }) {
	return (
		<strong className="font-semibold">
			<bdi>{name}</bdi>
		</strong>
	);
}

/**
 * WR-56: the route element for S2. Keyed by the link's code, so opening a new invite link while
 * S2 is on screen remounts it with the new code and its preview (React Router keeps the same
 * element when only the param changes).
 */
export function JoinRoute() {
	const { code } = useParams();
	return <JoinScreen key={code ?? ""} />;
}

/**
 * S2 Entrar numa mesa (UI-SPEC). One code field (typed, pasted code or pasted link), the name
 * only when the device has none yet, one primary button. Validation runs on submit (no
 * `required`, so no browser bubbles in the OS language); the device is created lazily.
 *
 * ACCS-05, Phase 2 D-21: the same field takes a recovery code. The preview tells the two apart, so
 * submitting waits for it: only then does the screen know whether a name is needed. A recovery
 * asks for none, and renames a device only after "Trocar nome" on its own card.
 */
export function JoinScreen() {
	const params = useParams();
	const dispatch = useAppDispatch();
	const navigate = useNavigate();
	const identity = useAppSelector((state) => state.identity);
	const ids = {
		code: useId(),
		codeError: useId(),
		codeHint: useId(),
	};
	const codeRef = useRef<HTMLInputElement>(null);
	const displayNameRef = useRef<HTMLInputElement>(null);
	const submitRef = useRef<HTMLButtonElement>(null);
	/** The code whose preview the screen is waiting for; older answers are ignored. */
	const previewFor = useRef<string | null>(null);
	/** The answer it is waiting for (null: the code changed meanwhile, or it could not be read). */
	const previewAnswer = useRef<Promise<CodePreview | null>>(Promise.resolve(null));
	const initialFocusDone = useRef(false);

	const fromLink = params.code !== undefined;
	const [code, setCode] = useState(() => extractInviteCode(params.code ?? ""));
	const [preview, setPreview] = useState<PreviewState>(() =>
		isValidInviteCode(code) ? { status: "loading", code } : { status: "idle" },
	);
	const [displayName, setDisplayName] = useState("");
	const [editingName, setEditingName] = useState(false);
	const [pending, setPending] = useState(false);
	const [codeError, setCodeError] = useState<string | null>(null);
	const [displayNameError, setDisplayNameError] = useState<string | null>(null);

	useEffect(() => {
		void dispatch(loadIdentity());
	}, [dispatch]);

	const knownName = identity.status === "ready" ? identity.displayName : null;
	const loadedPreview = preview.status === "ready" ? preview.preview : null;
	const recovering = loadedPreview?.kind === "recovery";
	const refusal = loadedPreview ? refusalOf(loadedPreview) : null;
	// A code nobody issued is refused like a spent one: there is nothing to send until it changes.
	const unknownCode =
		preview.status === "failed" &&
		preview.error instanceof ApiError &&
		preview.error.code === "invite_not_found";
	const hasTables = useAppSelector((state) => state.tables.items.length > 0);

	// "Voltar" depends on whether the device has tables (S4) or not (S1).
	useEffect(() => {
		if (identity.checked && identity.status !== "anonymous") void dispatch(loadMyTables());
	}, [dispatch, identity.checked, identity.status]);

	/** Asks the server about a 6-character code; only the answer for the latest code is kept. */
	function fetchPreview(target: string) {
		previewFor.current = target;
		previewAnswer.current = previewInvite(target).then(
			(loaded) => {
				if (previewFor.current !== target) return null;
				// The name field is about to leave: whoever was in it goes on from the button.
				if (loaded.kind === "recovery") {
					if (document.activeElement === displayNameRef.current) submitRef.current?.focus();
					// A name change opened on the invite form is not one for the seat coming back.
					setEditingName(false);
				}
				setPreview({ status: "ready", code: target, preview: loaded });
				return loaded;
			},
			(error: unknown) => {
				if (previewFor.current === target) setPreview({ status: "failed", code: target, error });
				return null;
			},
		);
	}

	// Arriving by link (D-20): the code is already there, so the preview starts right away.
	const linkCode = useRef(code);
	useEffect(() => {
		if (isValidInviteCode(linkCode.current)) fetchPreview(linkCode.current);
		// Runs once: later codes are fetched from the change handler.
	}, []);

	// UI-SPEC focus: by link → the name field (or the button when no name is asked for);
	// without a code → the code field. Waits until the identity check finished.
	useEffect(() => {
		if (initialFocusDone.current || !identity.checked) return;
		initialFocusDone.current = true;
		if (!fromLink) codeRef.current?.focus();
		else if (knownName || !displayNameRef.current) submitRef.current?.focus();
		else displayNameRef.current?.focus();
	}, [identity.checked, fromLink, knownName]);
	const formatted = formatInviteCode(code);
	const shownCodeError = hasFormatProblem(code) ? strings.validation.inviteCodeFormat : codeError;

	function handleCodeChange(value: string) {
		const next = extractInviteCode(value);
		setCodeError(null);
		if (next === code) return;
		setCode(next);
		// "Trocar nome" on a recovery card belongs to that code. Left open, the field would come back
		// with the invite form and take the focus from whoever is typing.
		if (recovering) setEditingName(false);
		if (isValidInviteCode(next)) {
			setPreview({ status: "loading", code: next });
			fetchPreview(next);
		} else {
			previewFor.current = null;
			setPreview({ status: "idle" });
		}
	}

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (pending) return;

		const codeOk = isValidInviteCode(code);
		const nameOk =
			(knownName !== null && !editingName) || displayNameSchema.safeParse(displayName).success;
		setCodeError(codeOk ? null : strings.validation.inviteCodeFormat);
		setDisplayNameError(codeOk || nameOk ? null : strings.validation.displayNameEmpty);
		if (!codeOk) {
			codeRef.current?.focus();
			return;
		}

		setPending(true);
		let loaded: CodePreview | null = null;
		try {
			// A preview that could not be read is asked for again: without it, a recovery code would be
			// sent as an invite, with a name nobody should have been asked for.
			if (preview.status === "failed") {
				setPreview({ status: "loading", code });
				fetchPreview(code);
			}
			loaded = await previewAnswer.current;
			// The card says why there is no preview, or the code changed and the click was for the old one.
			if (!loaded) return;
			if (loaded.kind === "recovery" && refusalOf(loaded)) return;
			// A name change counts only for the form it was asked on: the one on screen at this click.
			const renaming = editingName && (loaded.kind === "recovery") === recovering;
			const nameMissing =
				loaded.kind === "invite"
					? !nameOk
					: renaming && !displayNameSchema.safeParse(displayName).success;
			if (nameMissing) {
				setDisplayNameError(strings.validation.displayNameEmpty);
				displayNameRef.current?.focus();
				return;
			}
			await dispatch(
				loaded.kind === "recovery"
					? ensureDeviceForSeat(loaded.seatName)
					: ensureDevice(displayName),
			).unwrap();
			if (knownName && renaming && normalizeName(displayName) !== knownName) {
				try {
					await dispatch(renameDevice(displayName)).unwrap();
				} catch {
					setDisplayNameError(strings.nameDialog.saveError);
					displayNameRef.current?.focus();
					return;
				}
			}
			const { tableId } = await joinInvite(code);
			navigate(`/mesa/${tableId}`);
		} catch (error) {
			setCodeError(messageForError(error, errorContext(code, loaded)));
		} finally {
			setPending(false);
		}
	}

	return (
		<div className="relative">
			{/* First in the document, so first in the Tab order; the focus still starts below. */}
			<AppMenu className="absolute top-1 right-4" />
			<main className="flex min-h-svh justify-center px-4 pt-12">
				<Card className="h-fit w-full max-w-[440px]">
					<CardHeader className="gap-4">
						{/* Hidden only for someone who arrived by link and has no tables yet. */}
						{(!fromLink || hasTables) && (
							<Button asChild variant="ghost" className="w-fit">
								<Link to={hasTables ? "/mesas" : "/"}>
									<ArrowLeft aria-hidden="true" />
									{strings.common.back}
								</Link>
							</Button>
						)}
						<CardTitle className="text-2xl font-semibold tracking-(--tracking-display)">
							{s.title}
						</CardTitle>
					</CardHeader>
					<CardContent>
						<form className="flex flex-col gap-6" noValidate onSubmit={handleSubmit}>
							<div className="flex flex-col gap-2">
								<Label htmlFor={ids.code}>{s.codeLabel}</Label>
								<Input
									ref={codeRef}
									id={ids.code}
									className="h-11 text-center font-mono text-2xl tracking-widest md:text-2xl"
									autoComplete="off"
									autoCapitalize="characters"
									spellCheck={false}
									inputMode="text"
									placeholder={s.codePlaceholder}
									value={formatted}
									aria-invalid={shownCodeError ? true : undefined}
									aria-describedby={describedBy(shownCodeError && ids.codeError, ids.codeHint)}
									onChange={(e) => handleCodeChange(e.target.value)}
								/>
								{shownCodeError && (
									<p id={ids.codeError} role="alert" className="text-sm text-destructive">
										{shownCodeError}
									</p>
								)}
								<p id={ids.codeHint} className="text-sm text-muted-foreground">
									{s.recoveryHint}
								</p>
							</div>

							{preview.status === "loading" && <Skeleton className="h-14 w-full" />}
							{loadedPreview && !refusal && (
								<div
									data-testid="invite-preview"
									className="flex gap-2 rounded-lg bg-secondary p-4 text-sm"
								>
									{loadedPreview.kind === "recovery" ? (
										<>
											<KeyRound className="size-4 shrink-0 translate-y-0.5" aria-hidden="true" />
											<div className="flex min-w-0 flex-col gap-2 break-words">
												<p>
													{s.recoveryBefore}
													<BoldName name={loadedPreview.seatName} />
													{s.recoveryMiddle}
													<BoldName name={loadedPreview.tableName} />
													{s.recoveryAfter}
												</p>
												{/* Phase 2 D-23: the seat this device took later leaves the table. */}
												{loadedPreview.replacesSeatName !== null && (
													<p>
														{s.replacesBefore}
														<BoldName name={loadedPreview.seatName} />
														{s.replacesMiddle}
														<BoldName name={loadedPreview.replacesSeatName} />
														{s.replacesAfter}
													</p>
												)}
											</div>
										</>
									) : (
										<>
											<Users className="size-4 shrink-0 translate-y-0.5" aria-hidden="true" />
											<p className="min-w-0 break-words">
												{s.previewBefore}
												<BoldName name={loadedPreview.gmName} />
												{s.previewMiddle}
												<BoldName name={loadedPreview.tableName} />
												{s.previewAfter}
											</p>
										</>
									)}
								</div>
							)}
							{(refusal || preview.status === "failed") && (
								<div
									data-testid="invite-preview"
									role="alert"
									className="flex gap-2 rounded-lg bg-secondary p-4 text-sm text-destructive"
								>
									<CircleAlert className="size-4 shrink-0 translate-y-0.5" aria-hidden="true" />
									<p className="min-w-0 break-words">
										{refusal
											? errorText[refusal](errorContext(code, loadedPreview))
											: messageForError(
													preview.status === "failed" ? preview.error : undefined,
													errorContext(code, null),
												)}
									</p>
								</div>
							)}

							{/* A recovery asks for no name: a device that has one reads it, and may change it. */}
							{(!recovering || (knownName && !refusal)) && (
								<NameLine
									knownName={knownName}
									sentence={
										recovering ? { before: s.returningBefore, after: s.returningAfter } : undefined
									}
									editing={editingName}
									onEdit={() => {
										setDisplayName(knownName ?? "");
										setEditingName(true);
									}}
									value={displayName}
									onChange={setDisplayName}
									error={displayNameError}
									inputRef={displayNameRef}
								/>
							)}

							<Button
								ref={submitRef}
								type="submit"
								className="h-11 w-full"
								disabled={pending || unknownCode || (recovering && refusal !== null)}
							>
								{pending ? (
									<>
										<Loader2 className="animate-spin" aria-hidden="true" />
										{recovering ? s.recovering : s.submitting}
									</>
								) : recovering ? (
									s.recover
								) : (
									s.submit
								)}
							</Button>
						</form>
					</CardContent>
				</Card>
			</main>
		</div>
	);
}
