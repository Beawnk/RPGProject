import { displayNameSchema } from "@rpg/core";
import { Loader2 } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { renameDevice } from "@/store/identitySlice";
import { strings } from "@/strings";

const s = strings.nameDialog;

interface NameDialogProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

/**
 * D2 Seu nome (UI-SPEC, D-04): renames this device in every table. Events store the seat, not
 * the name, so messages already sent show the new name too.
 */
export function NameDialog({ open, onOpenChange }: NameDialogProps) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-w-[440px] p-6 sm:max-w-[440px]">
				{/* Radix mounts the content only while open: each opening starts from the current name. */}
				<NameDialogBody onClose={() => onOpenChange(false)} />
			</DialogContent>
		</Dialog>
	);
}

function NameDialogBody({ onClose }: { onClose: () => void }) {
	const dispatch = useAppDispatch();
	const currentName = useAppSelector((state) => state.identity.displayName) ?? "";
	const errorId = useId();
	const inputRef = useRef<HTMLInputElement>(null);
	const [value, setValue] = useState(currentName);
	const [fieldError, setFieldError] = useState<string | null>(null);
	const [saveError, setSaveError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (pending) return;
		if (!displayNameSchema.safeParse(value).success) {
			setFieldError(strings.validation.displayNameEmpty);
			inputRef.current?.focus();
			return;
		}
		setFieldError(null);
		setSaveError(null);
		setPending(true);
		try {
			await dispatch(renameDevice(value)).unwrap();
			onClose();
		} catch {
			setSaveError(s.saveError);
		} finally {
			setPending(false);
		}
	}

	return (
		<form className="flex flex-col gap-6" noValidate onSubmit={handleSubmit}>
			<DialogHeader>
				<DialogTitle className="text-xl font-semibold">{s.title}</DialogTitle>
				<DialogDescription>{s.body}</DialogDescription>
			</DialogHeader>
			<div className="flex flex-col gap-2">
				<Input
					ref={inputRef}
					className="h-11"
					maxLength={32}
					autoComplete="nickname"
					aria-label={strings.identity.nameLabel}
					value={value}
					aria-invalid={fieldError ? true : undefined}
					aria-describedby={fieldError ? errorId : undefined}
					onChange={(e) => setValue(e.target.value)}
				/>
				{fieldError && (
					<p id={errorId} className="text-sm text-destructive">
						{fieldError}
					</p>
				)}
			</div>
			{saveError && (
				<p role="alert" className="text-sm text-destructive">
					{saveError}
				</p>
			)}
			<DialogFooter className="gap-2">
				<Button type="button" variant="outline" onClick={onClose}>
					{s.keep}
				</Button>
				<Button type="submit" disabled={pending}>
					{pending ? (
						<>
							<Loader2 className="animate-spin" aria-hidden="true" />
							{s.saving}
						</>
					) : (
						s.save
					)}
				</Button>
			</DialogFooter>
		</form>
	);
}
