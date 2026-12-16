import { displayNameSchema, newClientCmdId, tableNameSchema } from "@rpg/core";
import { Loader2 } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createTable } from "@/services/api";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { ensureDevice, loadIdentity } from "@/store/identitySlice";
import { messageForError, strings } from "@/strings";

const s = strings.create;

interface FieldErrors {
	tableName?: string;
	displayName?: string;
}

/** Joins the ids of the texts that describe a field (helper and error), skipping empty ones. */
function describedBy(...ids: (string | false | undefined)[]): string | undefined {
	const joined = ids.filter(Boolean).join(" ");
	return joined || undefined;
}

/**
 * S3 Criar mesa, full-screen variant (UI-SPEC). Validation runs on submit in JS (no `required`,
 * so no browser bubbles in the OS language). The device is created on submit if needed.
 */
export function CreateScreen() {
	const dispatch = useAppDispatch();
	const navigate = useNavigate();
	const identity = useAppSelector((state) => state.identity);
	const ids = {
		tableName: useId(),
		tableNameError: useId(),
		displayName: useId(),
		displayNameHelper: useId(),
		displayNameError: useId(),
	};
	const tableNameRef = useRef<HTMLInputElement>(null);
	const displayNameRef = useRef<HTMLInputElement>(null);
	/**
	 * One id per table being created: kept after a failure and reused on retry, so a create that
	 * reached the server before the connection dropped is not duplicated (the server is idempotent
	 * per clientCmdId).
	 */
	const clientCmdIdRef = useRef<string | null>(null);

	const [tableName, setTableName] = useState("");
	const [displayName, setDisplayName] = useState("");
	const [pending, setPending] = useState(false);
	const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
	const [formError, setFormError] = useState<string | null>(null);

	useEffect(() => {
		void dispatch(loadIdentity());
	}, [dispatch]);

	const knownName = identity.status === "ready" ? identity.displayName : null;

	function validate(): FieldErrors {
		const errors: FieldErrors = {};
		if (!tableNameSchema.safeParse(tableName).success) {
			errors.tableName = strings.validation.tableNameEmpty;
		}
		if (!knownName && !displayNameSchema.safeParse(displayName).success) {
			errors.displayName = strings.validation.displayNameEmpty;
		}
		return errors;
	}

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (pending) return;

		const errors = validate();
		setFieldErrors(errors);
		if (errors.tableName) {
			tableNameRef.current?.focus();
			return;
		}
		if (errors.displayName) {
			displayNameRef.current?.focus();
			return;
		}

		setFormError(null);
		setPending(true);
		clientCmdIdRef.current ??= newClientCmdId((bytes) => crypto.getRandomValues(bytes));
		try {
			await dispatch(ensureDevice(displayName)).unwrap();
			const { tableId } = await createTable(tableName, clientCmdIdRef.current);
			clientCmdIdRef.current = null;
			navigate(`/mesa/${tableId}`);
		} catch (error) {
			setFormError(messageForError(error));
		} finally {
			setPending(false);
		}
	}

	return (
		<main className="flex min-h-svh justify-center px-4 pt-12">
			<Card className="h-fit w-full max-w-[440px]">
				<CardHeader>
					<CardTitle className="text-2xl font-semibold">{s.title}</CardTitle>
				</CardHeader>
				<CardContent>
					<form className="flex flex-col gap-6" noValidate onSubmit={handleSubmit}>
						<div className="flex flex-col gap-2">
							<Label htmlFor={ids.tableName}>{s.tableNameLabel}</Label>
							<Input
								ref={tableNameRef}
								id={ids.tableName}
								className="h-11"
								maxLength={60}
								placeholder={s.tableNamePlaceholder}
								value={tableName}
								aria-invalid={fieldErrors.tableName ? true : undefined}
								aria-describedby={describedBy(fieldErrors.tableName && ids.tableNameError)}
								onChange={(e) => setTableName(e.target.value)}
							/>
							{fieldErrors.tableName && (
								<p id={ids.tableNameError} className="text-sm text-destructive">
									{fieldErrors.tableName}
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
									aria-invalid={fieldErrors.displayName ? true : undefined}
									aria-describedby={describedBy(
										fieldErrors.displayName && ids.displayNameError,
										ids.displayNameHelper,
									)}
									onChange={(e) => setDisplayName(e.target.value)}
								/>
								{fieldErrors.displayName && (
									<p id={ids.displayNameError} className="text-sm text-destructive">
										{fieldErrors.displayName}
									</p>
								)}
								<p id={ids.displayNameHelper} className="text-sm text-muted-foreground">
									{strings.identity.nameHelper}
								</p>
							</div>
						)}

						<p className="text-sm text-muted-foreground">{s.gmHelper}</p>

						{formError && (
							<p role="alert" className="text-sm text-destructive">
								{formError}
							</p>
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
