import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { strings } from "@/strings";
import { CreateTableForm } from "./CreateTableForm";

interface CreateTableDialogProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

/** S3 Criar mesa opened from S4 (UI-SPEC): the same form in a Dialog, with a Heading title. */
export function CreateTableDialog({ open, onOpenChange }: CreateTableDialogProps) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			{/* No separate description: the form's own helper text explains the dialog. */}
			<DialogContent aria-describedby={undefined} className="max-w-[440px] p-6 sm:max-w-[440px]">
				<DialogHeader>
					<DialogTitle className="text-xl font-semibold">{strings.create.title}</DialogTitle>
				</DialogHeader>
				<CreateTableForm />
			</DialogContent>
		</Dialog>
	);
}
