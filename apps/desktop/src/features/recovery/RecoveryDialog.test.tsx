import { render, screen, within } from "@testing-library/react";
import { cloneElement } from "react";
import userEvent from "@testing-library/user-event";
import { extractInviteCode, type ActiveInvite } from "@rpg/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { inviteLink } from "@/features/invite/link";
import { copyText } from "@/lib/clipboard";
import { formatDayMonth, formatTime } from "@/lib/format";
import { ApiError, createRecovery, getRecovery, revokeRecovery } from "@/services/api";
import { RecoveryDialog } from "./RecoveryDialog";

vi.mock("@/services/api", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/services/api")>();
	return {
		...actual,
		getRecovery: vi.fn(),
		createRecovery: vi.fn(),
		revokeRecovery: vi.fn(),
	};
});
vi.mock("@/lib/clipboard", () => ({ copyText: vi.fn() }));

const getRecoveryMock = vi.mocked(getRecovery);
const createRecoveryMock = vi.mocked(createRecovery);
const revokeRecoveryMock = vi.mocked(revokeRecovery);
const copyTextMock = vi.mocked(copyText);

const TABLE_ID = "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e";
const SEAT_ID = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const EXPIRES = new Date(2026, 11, 22, 14, 30).getTime();
const code: ActiveInvite = { code: "K7M3QX", createdAt: 1, expiresAt: EXPIRES };

const UPDATE_ERROR = "Não foi possível atualizar o código. Tente de novo.";
const LOAD_ERROR = "Não foi possível carregar o código. Verifique sua internet e tente de novo.";
const COPY_FALLBACK = "Não deu para copiar automaticamente. Selecione o texto e use Ctrl+C.";
const VALIDITY = `Vale até ${formatDayMonth(EXPIRES)} às ${formatTime(EXPIRES)}, uma vez só.`;
const MESSAGE = `Ana, abre o app (ou ${inviteLink("K7M3QX")}) e usa o código K7M-3QX em "Entrar com código". Ele devolve seu lugar na mesa "A Sala Escura" e vale até ${formatDayMonth(EXPIRES)} às ${formatTime(EXPIRES)}.`;

function renderDialog() {
	const dialog = (
		<RecoveryDialog
			tableId={TABLE_ID}
			tableName="A Sala Escura"
			seatId={SEAT_ID}
			name="Ana"
			open
			onOpenChange={() => {}}
			onClosed={() => {}}
		/>
	);
	const { rerender } = render(dialog);
	return {
		user: userEvent.setup(),
		dialog: screen.getByRole("dialog"),
		// A new element, so React draws it again although nothing changed.
		rerender: () => rerender(cloneElement(dialog)),
	};
}

const button = (name: string) => screen.getByRole("button", { name });
const noButton = (name: string) => expect(screen.queryByRole("button", { name })).toBeNull();
/** The names drawn apart from the words around them, inside an element. */
const isolated = (element: Element) =>
	[...element.querySelectorAll("bdi")].map((name) => name.textContent);

async function openWithCode() {
	getRecoveryMock.mockResolvedValue({ recovery: code });
	const view = renderDialog();
	await screen.findByText("K7M-3QX");
	return view;
}

/** "Cancelar código" and then the button of the same name in the confirmation. */
async function confirmCancel(user: ReturnType<typeof userEvent.setup>) {
	await user.click(button("Cancelar código"));
	const confirm = await screen.findByRole("alertdialog");
	await user.click(within(confirm).getByRole("button", { name: "Cancelar código" }));
}

beforeEach(() => {
	getRecoveryMock.mockReset().mockResolvedValue({ recovery: null });
	createRecoveryMock.mockReset().mockResolvedValue(code);
	revokeRecoveryMock.mockReset().mockResolvedValue({ revoked: true });
	copyTextMock.mockReset().mockResolvedValue(true);
});

describe("D3 when the code cannot be read (ACCS-05)", () => {
	it("offers only 'Tentar de novo', never 'Gerar código', and loads again on click", async () => {
		getRecoveryMock.mockRejectedValueOnce(new ApiError("network"));
		const { user, dialog } = renderDialog();

		expect(await within(dialog).findByText(LOAD_ERROR)).toBeInTheDocument();
		expect(
			within(dialog)
				.getAllByRole("button")
				.map((b) => b.textContent),
		).toEqual(["Tentar de novo", "Fechar"]);
		noButton("Gerar código");
		expect(createRecoveryMock).not.toHaveBeenCalled();

		getRecoveryMock.mockResolvedValue({ recovery: code });
		await user.click(button("Tentar de novo"));
		expect(await within(dialog).findByText("K7M-3QX")).toBeInTheDocument();
		expect(within(dialog).queryByText(LOAD_ERROR)).toBeNull();
		expect(createRecoveryMock).not.toHaveBeenCalled();
	});
});

describe("D3 without a code", () => {
	it("says when to use it, warns about the old device and has nothing to copy or cancel", async () => {
		const { dialog } = renderDialog();
		await screen.findByRole("button", { name: "Gerar código" });

		expect(dialog).toHaveAccessibleName("Código de recuperação de Ana");
		expect(dialog).toHaveTextContent(
			"Use quando Ana trocar de computador ou perder o acesso. O código vale uma vez, por 24 horas, e só devolve o lugar de Ana nesta mesa.",
		);
		expect(dialog).toHaveTextContent("No aparelho antigo, Ana perde o lugar nesta mesa.");
		expect(isolated(dialog)).toEqual(["Ana", "Ana", "Ana", "Ana"]);
		noButton("Copiar código");
		noButton("Cancelar código");
		expect(within(dialog).queryByText(/Vale até/)).toBeNull();
	});

	it("generates the code and shows it with both copies and the validity", async () => {
		const { user, dialog } = renderDialog();
		await user.click(await screen.findByRole("button", { name: "Gerar código" }));

		expect(createRecoveryMock).toHaveBeenCalledExactlyOnceWith(TABLE_ID, SEAT_ID);
		expect(await within(dialog).findByText("K7M-3QX")).toBeInTheDocument();
		expect(within(dialog).getByText("Código")).toBeInTheDocument();
		expect(button("Copiar código")).toBeInTheDocument();
		expect(isolated(button("Copiar mensagem para Ana"))).toEqual(["Ana"]);
		expect(within(dialog).getByText(VALIDITY)).toBeInTheDocument();
		expect(dialog).toHaveAccessibleDescription(VALIDITY);
		expect(button("Cancelar código")).toBeInTheDocument();
		// The explanation belongs to the state without a code.
		expect(within(dialog).queryByText(/Use quando/)).toBeNull();
		noButton("Gerar código");
	});

	it("shows 'Gerando…' on a disabled button while it works", async () => {
		createRecoveryMock.mockReturnValue(new Promise(() => {}));
		const { user } = renderDialog();
		await user.click(await screen.findByRole("button", { name: "Gerar código" }));

		expect(button("Gerando…")).toBeDisabled();
		await user.click(button("Gerando…"));
		expect(createRecoveryMock).toHaveBeenCalledTimes(1);
	});

	it("shows a failure to generate inside the dialog and works again", async () => {
		createRecoveryMock.mockRejectedValueOnce(new ApiError("network"));
		const { user, dialog } = renderDialog();
		await user.click(await screen.findByRole("button", { name: "Gerar código" }));

		expect(await within(dialog).findByRole("alert")).toHaveTextContent(UPDATE_ERROR);
		await user.click(button("Gerar código"));
		expect(await within(dialog).findByText("K7M-3QX")).toBeInTheDocument();
		expect(within(dialog).queryByRole("alert")).toBeNull();
	});
});

describe("D3 copies", () => {
	it("copies the code", async () => {
		const { user } = await openWithCode();
		await user.click(button("Copiar código"));
		expect(copyTextMock).toHaveBeenCalledExactlyOnceWith("K7M-3QX");
		expect(await screen.findByRole("button", { name: "Copiado!" })).toBeInTheDocument();
	});

	it("copies the message with the link, the code, the table and the date", async () => {
		const { user } = await openWithCode();
		await user.click(button("Copiar mensagem para Ana"));
		expect(copyTextMock).toHaveBeenCalledExactlyOnceWith(MESSAGE);
		// Pasted whole into the code field of S2, it still gives the code.
		expect(extractInviteCode(MESSAGE)).toBe("K7M3QX");
		expect(await screen.findByRole("button", { name: "Copiado!" })).toBeInTheDocument();
		expect(screen.queryByRole("textbox")).toBeNull();
	});

	it("selects the code with the Ctrl+C hint when the clipboard refuses", async () => {
		copyTextMock.mockResolvedValue(false);
		const { user } = await openWithCode();
		await user.click(button("Copiar código"));
		expect(await screen.findByText(COPY_FALLBACK)).toBeInTheDocument();
		expect(window.getSelection()?.toString()).toBe("K7M-3QX");
	});

	it("the box of the message takes the focus once, not each time the table changes", async () => {
		copyTextMock.mockResolvedValue(false);
		const { user, rerender } = await openWithCode();
		await user.click(button("Copiar mensagem para Ana"));
		expect(await screen.findByRole("textbox")).toHaveFocus();
		button("Cancelar código").focus();
		rerender();
		expect(button("Cancelar código")).toHaveFocus();
	});

	it("shows the message selected with the Ctrl+C hint when the clipboard refuses it", async () => {
		copyTextMock.mockResolvedValue(false);
		const { user } = await openWithCode();
		await user.click(button("Copiar mensagem para Ana"));

		const box = await screen.findByRole<HTMLTextAreaElement>("textbox", {
			name: "Copiar mensagem para Ana",
		});
		expect(box).toHaveValue(MESSAGE);
		expect(box).toHaveFocus();
		expect([box.selectionStart, box.selectionEnd]).toEqual([0, MESSAGE.length]);
		expect(screen.getByRole("alert")).toHaveTextContent(COPY_FALLBACK);

		copyTextMock.mockResolvedValue(true);
		await user.click(button("Copiar código"));
		expect(screen.queryByText(COPY_FALLBACK)).toBeNull();
		expect(screen.queryByRole("textbox")).toBeNull();
	});
});

describe("D3 'Cancelar código'", () => {
	it("asks first, and keeping the code calls nothing", async () => {
		const { user } = await openWithCode();
		await user.click(button("Cancelar código"));
		const confirm = await screen.findByRole("alertdialog");

		expect(confirm).toHaveAccessibleName("Cancelar o código de Ana?");
		expect(confirm).toHaveAccessibleDescription(
			"O código K7M-3QX para de funcionar na hora. Ana continua na mesa no aparelho de agora.",
		);
		expect(isolated(confirm)).toEqual(["Ana", "Ana"]);
		await user.click(within(confirm).getByRole("button", { name: "Manter código" }));

		expect(revokeRecoveryMock).not.toHaveBeenCalled();
		expect(screen.getByText("K7M-3QX")).toBeInTheDocument();
	});

	it("cancels with one call and goes back to the state without a code", async () => {
		const { user } = await openWithCode();
		await confirmCancel(user);

		expect(await screen.findByRole("button", { name: "Gerar código" })).toBeInTheDocument();
		expect(revokeRecoveryMock).toHaveBeenCalledExactlyOnceWith(TABLE_ID, SEAT_ID);
		expect(screen.queryByText("K7M-3QX")).toBeNull();
		expect(createRecoveryMock).not.toHaveBeenCalled();
	});

	it("keeps the code on screen with the error when cancelling fails, one call each time", async () => {
		revokeRecoveryMock.mockRejectedValueOnce(new ApiError("network"));
		const { user, dialog } = await openWithCode();
		await confirmCancel(user);

		expect(await within(dialog).findByRole("alert")).toHaveTextContent(UPDATE_ERROR);
		expect(within(dialog).getByText("K7M-3QX")).toBeInTheDocument();
		expect(revokeRecoveryMock).toHaveBeenCalledTimes(1);

		await confirmCancel(user);
		expect(await screen.findByRole("button", { name: "Gerar código" })).toBeInTheDocument();
		expect(revokeRecoveryMock).toHaveBeenCalledTimes(2);
		expect(screen.queryByRole("alert")).toBeNull();
	});

	it("cannot be asked again while the first cancel is on its way", async () => {
		revokeRecoveryMock.mockReturnValue(new Promise(() => {}));
		const { user } = await openWithCode();
		await confirmCancel(user);

		expect(button("Cancelar código")).toBeDisabled();
		expect(revokeRecoveryMock).toHaveBeenCalledTimes(1);
	});
});
