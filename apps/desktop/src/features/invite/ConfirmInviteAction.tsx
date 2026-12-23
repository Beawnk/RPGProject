import type { ReactNode } from "react";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

interface ConfirmInviteActionProps {
	/** The button that opens the confirmation (rendered through AlertDialogTrigger asChild). */
	children: ReactNode;
	title: ReactNode;
	body: ReactNode;
	cancelLabel: string;
	confirmLabel: string;
	/** 'destructive' = "Revogar convite" (--destructive-strong); 'primary' = "Gerar código novo". */
	variant: "destructive" | "primary";
	onConfirm: () => void;
}

/**
 * UI-SPEC "Destructive confirmation": every change of a code asks before acting (D1, and "Cancelar
 * código" of D3).
 */
export function ConfirmInviteAction({
	children,
	title,
	body,
	cancelLabel,
	confirmLabel,
	variant,
	onConfirm,
}: ConfirmInviteActionProps) {
	return (
		<AlertDialog>
			<AlertDialogTrigger asChild>{children}</AlertDialogTrigger>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>{title}</AlertDialogTitle>
					<AlertDialogDescription>{body}</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel className="h-11">{cancelLabel}</AlertDialogCancel>
					<AlertDialogAction
						className={
							variant === "destructive"
								? "h-11 bg-destructive-strong text-destructive-strong-foreground hover:bg-destructive-strong/90"
								: "h-11"
						}
						onClick={onConfirm}
					>
						{confirmLabel}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}
