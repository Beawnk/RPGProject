import { ArrowLeft } from "lucide-react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AppMenu } from "@/features/menu/AppMenu";
import { CreateTableForm } from "@/features/tables/CreateTableForm";
import { useAppSelector } from "@/store/hooks";
import { strings } from "@/strings";

/**
 * S3 Criar mesa, full-screen variant (UI-SPEC: first time, device without tables). From S4 the
 * same form opens as CreateTableDialog. "Voltar" goes to S4 when the device has tables, else S1.
 */
export function CreateScreen() {
	const hasTables = useAppSelector((state) => state.tables.items.length > 0);

	return (
		<div className="relative">
			{/* First in the document, so first in the Tab order. */}
			<AppMenu className="absolute top-1 right-4" />
			<main className="flex min-h-svh justify-center px-4 pt-12">
				<Card className="h-fit w-full max-w-[440px]">
					<CardHeader className="gap-4">
						<Button asChild variant="ghost" className="w-fit">
							<Link to={hasTables ? "/mesas" : "/"}>
								<ArrowLeft aria-hidden="true" />
								{strings.common.back}
							</Link>
						</Button>
						<CardTitle className="text-2xl font-semibold tracking-(--tracking-display)">
							{strings.create.title}
						</CardTitle>
					</CardHeader>
					<CardContent>
						<CreateTableForm />
					</CardContent>
				</Card>
			</main>
		</div>
	);
}
