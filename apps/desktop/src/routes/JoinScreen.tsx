import {
	INVITE_ALPHABET,
	INVITE_CODE_LENGTH,
	displayNameSchema,
	extractInviteCode,
	formatInviteCode,
	isValidInviteCode,
} from "@rpg/core";
import { ArrowLeft, Loader2 } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { joinInvite } from "@/services/api";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { ensureDevice, loadIdentity } from "@/store/identitySlice";
import { messageForError, strings } from "@/strings";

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
		displayName: useId(),
		displayNameHelper: useId(),
		displayNameError: useId(),
	};
	const codeRef = useRef<HTMLInputElement>(null);
	const displayNameRef = useRef<HTMLInputElement>(null);

	const fromLink = params.code !== undefined;
	const [code, setCode] = useState(() => extractInviteCode(params.code ?? ""));
	const [displayName, setDisplayName] = useState("");
	const [pending, setPending] = useState(false);
	const [codeError, setCodeError] = useState<string | null>(null);
	const [displayNameError, setDisplayNameError] = useState<string | null>(null);

	useEffect(() => {
		void dispatch(loadIdentity());
	}, [dispatch]);

	const knownName = identity.status === "ready" ? identity.displayName : null;
	const formatted = formatInviteCode(code);
	const shownCodeError = hasFormatProblem(code) ? strings.validation.inviteCodeFormat : codeError;

	function handleCodeChange(value: string) {
		setCode(extractInviteCode(value));
		setCodeError(null);
	}

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (pending) return;

		const codeOk = isValidInviteCode(code);
		const nameOk = Boolean(knownName) || displayNameSchema.safeParse(displayName).success;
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
			const { tableId } = await joinInvite(code);
			navigate(`/mesa/${tableId}`);
		} catch (error) {
			setCodeError(messageForError(error, { code: formatted }));
		} finally {
			setPending(false);
		}
	}

	return (
		<main className="flex min-h-svh justify-center px-4 pt-12">
			<Card className="h-fit w-full max-w-[440px]">
				<CardHeader className="gap-4">
					{!fromLink && (
						<Button asChild variant="ghost" className="w-fit">
							<Link to="/">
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

						{knownName ? (
							<p className="text-sm">
								{strings.identity.joiningAsBefore}
								<strong className="font-semibold">{knownName}</strong>
								{strings.identity.joiningAsAfter}
							</p>
						) : (
							<div className="flex flex-col gap-2">
								<Label htmlFor={ids.displayName}>{strings.identity.nameLabel}</Label>
								<Input
									ref={displayNameRef}
									id={ids.displayName}
									className="h-11"
									maxLength={32}
									autoComplete="nickname"
									value={displayName}
									aria-invalid={displayNameError ? true : undefined}
									aria-describedby={describedBy(
										displayNameError && ids.displayNameError,
										ids.displayNameHelper,
									)}
									onChange={(e) => setDisplayName(e.target.value)}
								/>
								{displayNameError && (
									<p id={ids.displayNameError} className="text-sm text-destructive">
										{displayNameError}
									</p>
								)}
								<p id={ids.displayNameHelper} className="text-sm text-muted-foreground">
									{strings.identity.nameHelper}
								</p>
							</div>
						)}

						<Button type="submit" className="h-11 w-full" disabled={pending}>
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
