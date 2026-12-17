import { displayNameSchema, newClientCmdId, normalizeName, tableNameSchema } from "@rpg/core";
import { Loader2 } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NameLine } from "@/features/identity/NameLine";
import { createTable } from "@/services/api";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { ensureDevice, loadIdentity, renameDevice } from "@/store/identitySlice";
import { messageForError, strings } from "@/strings";

const s = strings.create;

interface FieldErrors {
	tableName?: string;
	displayName?: string;
}

/**
 * The S3 form (UI-SPEC), shared by the full-screen CreateScreen and the CreateTableDialog
 * opened from S4. Validation runs on submit in JS (no `required`, so no browser bubbles in the
 * OS language). The device is created on submit if needed; a name changed through
 * "Trocar nome" is saved before the table is created.
 */
export function CreateTableForm() {
	const dispatch = useAppDispatch();
	const navigate = useNavigate();
	const identity = useAppSelector((state) => state.identity);
	const ids = { tableName: useId(), tableNameError: useId() };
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
	const [editingName, setEditingName] = useState(false);
	const [pending, setPending] = useState(false);
	const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
	const [formError, setFormError] = useState<string | null>(null);

	useEffect(() => {
		void dispatch(loadIdentity());
	}, [dispatch]);

	const knownName = identity.status === "ready" ? identity.displayName : null;
	const nameFieldShown = !knownName || editingName;

	function validate(): FieldErrors {
		const errors: FieldErrors = {};
		if (!tableNameSchema.safeParse(tableName).success) {
			errors.tableName = strings.validation.tableNameEmpty;
		}
		if (nameFieldShown && !displayNameSchema.safeParse(displayName).success) {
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
			if (knownName && editingName && normalizeName(displayName) !== knownName) {
				try {
					await dispatch(renameDevice(displayName)).unwrap();
				} catch {
					setFieldErrors({ displayName: strings.nameDialog.saveError });
					displayNameRef.current?.focus();
					return;
				}
			}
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
					aria-describedby={fieldErrors.tableName ? ids.tableNameError : undefined}
					onChange={(e) => setTableName(e.target.value)}
				/>
				{fieldErrors.tableName && (
					<p id={ids.tableNameError} className="text-sm text-destructive">
						{fieldErrors.tableName}
					</p>
				)}
			</div>

			<NameLine
				knownName={knownName}
				editing={editingName}
				onEdit={() => {
					setDisplayName(knownName ?? "");
					setEditingName(true);
				}}
				value={displayName}
				onChange={setDisplayName}
				error={fieldErrors.displayName}
				inputRef={displayNameRef}
			/>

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
	);
}
