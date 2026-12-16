import { newClientCmdId } from "@rpg/core";
import { Loader2 } from "lucide-react";
import { useEffect, useId, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createTable } from "@/services/api";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { ensureDevice, loadIdentity } from "@/store/identitySlice";
import { strings } from "@/strings";

const s = strings.create;

/** S3 Criar mesa, full-screen variant (UI-SPEC). The device is created on submit if needed. */
export function CreateScreen() {
	const dispatch = useAppDispatch();
	const navigate = useNavigate();
	const identity = useAppSelector((state) => state.identity);
	const ids = { tableName: useId(), displayName: useId() };

	const [tableName, setTableName] = useState("");
	const [displayName, setDisplayName] = useState("");
	const [pending, setPending] = useState(false);

	useEffect(() => {
		void dispatch(loadIdentity());
	}, [dispatch]);

	const knownName = identity.status === "ready" ? identity.displayName : null;

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setPending(true);
		try {
			await dispatch(ensureDevice(displayName)).unwrap();
			const clientCmdId = newClientCmdId((bytes) => crypto.getRandomValues(bytes));
			const { tableId } = await createTable(tableName, clientCmdId);
			navigate(`/mesa/${tableId}`);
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
								id={ids.tableName}
								className="h-11"
								maxLength={60}
								placeholder={s.tableNamePlaceholder}
								value={tableName}
								onChange={(e) => setTableName(e.target.value)}
							/>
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
									id={ids.displayName}
									className="h-11"
									maxLength={32}
									autoComplete="nickname"
									value={displayName}
									onChange={(e) => setDisplayName(e.target.value)}
								/>
								<p className="text-sm text-muted-foreground">{strings.identity.nameHelper}</p>
							</div>
						)}

						<p className="text-sm text-muted-foreground">{s.gmHelper}</p>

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
