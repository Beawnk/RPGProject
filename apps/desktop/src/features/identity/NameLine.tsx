import { useEffect, useId, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { strings } from "@/strings";

interface NameLineProps {
	/** The device's current name, or null when it has none yet. */
	knownName: string | null;
	/** The words around the known name, when they are not "Você vai entrar como". */
	sentence?: { before: string; after: string };
	/** true after "Trocar nome": the field shows, prefilled, even with a known name. */
	editing: boolean;
	onEdit: () => void;
	value: string;
	onChange: (value: string) => void;
	error: string | null | undefined;
	inputRef: RefObject<HTMLInputElement | null>;
}

/**
 * The name part of S2 and S3 (UI-SPEC, D-04). A device with a name sees "Você vai entrar como
 * **{nome}**." ("voltar" when a seat is being recovered) and "Trocar nome", which reopens the field right there; a device without a name
 * sees the field and its helper. Validation and saving stay in the form that uses it.
 */
export function NameLine({
	knownName,
	sentence = {
		before: strings.identity.joiningAsBefore,
		after: strings.identity.joiningAsAfter,
	},
	editing,
	onEdit,
	value,
	onChange,
	error,
	inputRef,
}: NameLineProps) {
	const ids = { input: useId(), helper: useId(), error: useId() };

	// "Trocar nome" puts the focus in the field it just opened.
	useEffect(() => {
		if (editing) inputRef.current?.focus();
	}, [editing, inputRef]);

	if (knownName && !editing) {
		return (
			<div className="flex flex-wrap items-center gap-2">
				<p className="min-w-0 text-sm break-words">
					{sentence.before}
					<strong className="font-semibold">
						<bdi>{knownName}</bdi>
					</strong>
					{sentence.after}
				</p>
				<Button type="button" variant="link" className="h-auto px-0" onClick={onEdit}>
					{strings.identity.changeName}
				</Button>
			</div>
		);
	}

	const describedBy = [error ? ids.error : null, ids.helper].filter(Boolean).join(" ");
	return (
		<div className="flex flex-col gap-2">
			<Label htmlFor={ids.input}>{strings.identity.nameLabel}</Label>
			<Input
				ref={inputRef}
				id={ids.input}
				className="h-11"
				maxLength={32}
				autoComplete="nickname"
				value={value}
				aria-invalid={error ? true : undefined}
				aria-describedby={describedBy}
				onChange={(e) => onChange(e.target.value)}
			/>
			{error && (
				<p id={ids.error} className="text-sm text-destructive">
					{error}
				</p>
			)}
			<p id={ids.helper} className="text-sm text-muted-foreground">
				{strings.identity.nameHelper}
			</p>
		</div>
	);
}
