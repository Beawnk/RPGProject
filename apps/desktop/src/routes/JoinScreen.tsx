import {
	INVITE_ALPHABET,
	INVITE_CODE_LENGTH,
	displayNameSchema,
	extractInviteCode,
	formatInviteCode,
	isValidInviteCode,
	normalizeName,
	type InvitePreview,
} from "@rpg/core";
import { ArrowLeft, CircleAlert, Loader2, Users } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { NameLine } from "@/features/identity/NameLine";
import { formatDayMonth } from "@/lib/format";
import { joinInvite, previewInvite } from "@/services/api";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { ensureDevice, loadIdentity, renameDevice } from "@/store/identitySlice";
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
	| { status: "ready"; code: string; preview: InvitePreview }
	| { status: "failed"; code: string; error: unknown };

/** What the pt-BR error texts may mention: the formatted code, and from the preview the table and date. */
function errorContext(code: string, preview: InvitePreview | null): ErrorContext {
	return {
		code: formatInviteCode(code),
		tableName: preview?.tableName,
		date: preview ? formatDayMonth(preview.expiresAt) : undefined,
	};
}

/** The invite statuses that refuse a join, as the error code the texts map. */
const REFUSAL = {
	expired: "invite_expired",
	revoked: "invite_revoked",
	full: "table_full",
} as const;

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
 */
export function JoinScreen() {
	const params = useParams();
	const dispatch = useAppDispatch();
	const navigate = useNavigate();
	const identity = useAppSelector((state) => state.identity);
	const ids = {
		code: useId(),
		codeError: useId(),
	};
	const codeRef = useRef<HTMLInputElement>(null);
	const displayNameRef = useRef<HTMLInputElement>(null);
	const submitRef = useRef<HTMLButtonElement>(null);
	/** The code whose preview the screen is waiting for; older answers are ignored. */
	const previewFor = useRef<string | null>(null);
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
	const nameFieldShown = !knownName || editingName;
	const hasTables = useAppSelector((state) => state.tables.items.length > 0);

	// "Voltar" depends on whether the device has tables (S4) or not (S1).
	useEffect(() => {
		if (identity.checked && identity.status !== "anonymous") void dispatch(loadMyTables());
	}, [dispatch, identity.checked, identity.status]);

	/** Asks the server about a 6-character code; only the answer for the latest code is kept. */
	function fetchPreview(target: string) {
		previewFor.current = target;
		previewInvite(target).then(
			(loaded) => {
				if (previewFor.current === target) {
					setPreview({ status: "ready", code: target, preview: loaded });
				}
			},
			(error: unknown) => {
				if (previewFor.current === target) setPreview({ status: "failed", code: target, error });
			},
		);
	}

	// Arriving by link (D-20): the code is already there, so the preview starts right away.
	const linkCode = useRef(code);
	useEffect(() => {
		if (isValidInviteCode(linkCode.current)) fetchPreview(linkCode.current);
		// Runs once: later codes are fetched from the change handler.
	}, []);

	// UI-SPEC focus: by link → the name field (or the button when the device has a name);
	// without a code → the code field. Waits until the identity check finished.
	useEffect(() => {
		if (initialFocusDone.current || !identity.checked) return;
		initialFocusDone.current = true;
		if (!fromLink) codeRef.current?.focus();
		else if (knownName) submitRef.current?.focus();
		else displayNameRef.current?.focus();
	}, [identity.checked, fromLink, knownName]);
	const formatted = formatInviteCode(code);
	const shownCodeError = hasFormatProblem(code) ? strings.validation.inviteCodeFormat : codeError;

	function handleCodeChange(value: string) {
		const next = extractInviteCode(value);
		setCodeError(null);
		if (next === code) return;
		setCode(next);
		if (isValidInviteCode(next)) {
			setPreview({ status: "loading", code: next });
			fetchPreview(next);
		} else {
			previewFor.current = null;
			setPreview({ status: "idle" });
		}
	}

	const loadedPreview = preview.status === "ready" ? preview.preview : null;

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (pending) return;

		const codeOk = isValidInviteCode(code);
		const nameOk = !nameFieldShown || displayNameSchema.safeParse(displayName).success;
		setCodeError(codeOk ? null : strings.validation.inviteCodeFormat);
		setDisplayNameError(nameOk ? null : strings.validation.displayNameEmpty);
		if (!codeOk) {
			codeRef.current?.focus();
			return;
		}
		if (!nameOk) {
			displayNameRef.current?.focus();
			return;
		}

		setPending(true);
		try {
			await dispatch(ensureDevice(displayName)).unwrap();
			if (knownName && editingName && normalizeName(displayName) !== knownName) {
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
			setCodeError(messageForError(error, errorContext(code, loadedPreview)));
		} finally {
			setPending(false);
		}
	}

	return (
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
					<CardTitle className="text-2xl font-semibold">{s.title}</CardTitle>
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
								aria-describedby={describedBy(shownCodeError && ids.codeError)}
								onChange={(e) => handleCodeChange(e.target.value)}
							/>
							{shownCodeError && (
								<p id={ids.codeError} role="alert" className="text-sm text-destructive">
									{shownCodeError}
								</p>
							)}
						</div>

						{preview.status === "loading" && <Skeleton className="h-14 w-full" />}
						{preview.status === "ready" && preview.preview.status === "ok" && (
							<div
								data-testid="invite-preview"
								className="flex gap-2 rounded-lg bg-secondary p-4 text-sm"
							>
								<Users className="size-4 shrink-0 translate-y-0.5" aria-hidden="true" />
								<p className="min-w-0 break-words">
									{s.previewBefore}
									<strong className="font-semibold">{preview.preview.gmName}</strong>
									{s.previewMiddle}
									<strong className="font-semibold">{preview.preview.tableName}</strong>
									{s.previewAfter}
								</p>
							</div>
						)}
						{((preview.status === "ready" && preview.preview.status !== "ok") ||
							preview.status === "failed") && (
							<div
								data-testid="invite-preview"
								role="alert"
								className="flex gap-2 rounded-lg bg-secondary p-4 text-sm text-destructive"
							>
								<CircleAlert className="size-4 shrink-0 translate-y-0.5" aria-hidden="true" />
								<p className="min-w-0 break-words">
									{preview.status === "ready" && preview.preview.status !== "ok"
										? errorText[REFUSAL[preview.preview.status]](
												errorContext(preview.code, preview.preview),
											)
										: messageForError(
												preview.status === "failed" ? preview.error : undefined,
												errorContext(preview.code, null),
											)}
								</p>
							</div>
						)}

						<NameLine
							knownName={knownName}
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

						<Button ref={submitRef} type="submit" className="h-11 w-full" disabled={pending}>
							{pending ? (
								<>
									<Loader2 className="animate-spin" aria-hidden="true" />
									{s.submitting}
								</>
							) : (
								s.submit
							)}
						</Button>
					</form>
				</CardContent>
			</Card>
		</main>
	);
}
