import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { InviteState } from "@rpg/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copyText } from "@/lib/clipboard";
import { formatDayMonth, formatTime } from "@/lib/format";
import { ApiError, createInvite, getInvite, revokeInvite } from "@/services/api";
import { strings } from "@/strings";
import { InviteDialog } from "./InviteDialog";
import { inviteLink } from "./link";

vi.mock("@/services/api", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/services/api")>();
	return {
		...actual,
		getInvite: vi.fn(),
		createInvite: vi.fn(),
		revokeInvite: vi.fn(),
	};
});

vi.mock("@/lib/clipboard", () => ({ copyText: vi.fn() }));

const getInviteMock = vi.mocked(getInvite);
const createInviteMock = vi.mocked(createInvite);
const revokeInviteMock = vi.mocked(revokeInvite);
const copyTextMock = vi.mocked(copyText);

const s = strings.invite;
const TABLE_ID = "6f1c2a8e-0b7d-4c55-9a3e-2f4d5b6c7d8e";
const TABLE_NAME = "A Sala Escura";
const EXPIRES = new Date(2026, 11, 22, 14, 30).getTime();
const UPDATE_ERROR = "Não foi possível atualizar o convite. Tente de novo.";
const COPY_FALLBACK = "Não deu para copiar automaticamente. Selecione o texto e use Ctrl+C.";

function activeState(playerCount = 2, code = "K7M3QX"): InviteState {
	return {
		invite: { code, createdAt: EXPIRES - 7 * 24 * 60 * 60 * 1000, expiresAt: EXPIRES },
		lastExpiredAt: null,
		playerCount,
	};
}

function renderDialog() {
	render(<InviteDialog tableId={TABLE_ID} tableName={TABLE_NAME} open onOpenChange={() => {}} />);
	return userEvent.setup();
}

/** Waits for the active-invite view (the code block) to be on screen. */
const loadedCode = (code = "K7M-3QX") => screen.findByText(code);

beforeEach(() => {
	getInviteMock.mockReset();
	createInviteMock.mockReset();
	revokeInviteMock.mockReset();
	copyTextMock.mockReset();
});

afterEach(() => {
	vi.useRealTimers();
});

describe("InviteDialog with an active invite", () => {
	it("shows code, link, validity and the seats line", async () => {
		getInviteMock.mockResolvedValue(activeState(2));
		renderDialog();

		await loadedCode();
		expect(screen.getByDisplayValue(inviteLink("K7M3QX"))).toBeTruthy();
		expect(
			screen.getByText(`Vale até ${formatDayMonth(EXPIRES)} às ${formatTime(EXPIRES)}.`),
		).toBeTruthy();
		expect(screen.getByText("2 de 6 vagas de jogador ocupadas.")).toBeTruthy();
	});

	it("says the table is full when 6 players are seated", async () => {
		getInviteMock.mockResolvedValue(activeState(6));
		renderDialog();

		await loadedCode();
		expect(
			screen.getByText("A mesa está cheia (6 de 6 jogadores). O convite não aceita mais ninguém."),
		).toBeTruthy();
		expect(screen.queryByText(/vagas de jogador ocupadas/)).toBeNull();
	});
});

describe("InviteDialog without an active invite", () => {
	it("shows when the last invite expired above the explanation", async () => {
		getInviteMock.mockResolvedValue({ invite: null, lastExpiredAt: EXPIRES, playerCount: 1 });
		renderDialog();

		expect(
			await screen.findByText(`O último convite venceu em ${formatDayMonth(EXPIRES)}.`),
		).toBeTruthy();
		expect(screen.getByText(s.intro)).toBeTruthy();
		expect(screen.getByRole("button", { name: "Gerar convite" })).toBeTruthy();
	});

	it("does not show the expiry line when no invite expired", async () => {
		getInviteMock.mockResolvedValue({ invite: null, lastExpiredAt: null, playerCount: 0 });
		renderDialog();

		await screen.findByRole("button", { name: "Gerar convite" });
		expect(screen.queryByText(/O último convite venceu/)).toBeNull();
	});
});

describe("copy buttons", () => {
	it("'Copiar código' shows 'Copiado!' for 2 seconds and announces it", async () => {
		getInviteMock.mockResolvedValue(activeState());
		copyTextMock.mockResolvedValue(true);
		renderDialog();
		await loadedCode();

		vi.useFakeTimers();
		await act(async () => {
			fireEvent.click(screen.getByRole("button", { name: "Copiar código" }));
		});

		expect(copyTextMock).toHaveBeenCalledWith("K7M-3QX");
		expect(screen.getByRole("button", { name: "Copiado!" })).toBeTruthy();
		const live = document.querySelector('[aria-live="polite"]');
		expect(live?.textContent).toBe("Copiado!");

		act(() => {
			vi.advanceTimersByTime(1999);
		});
		expect(screen.getByRole("button", { name: "Copiado!" })).toBeTruthy();
		act(() => {
			vi.advanceTimersByTime(1);
		});
		expect(screen.getByRole("button", { name: "Copiar código" })).toBeTruthy();
		expect(screen.queryByRole("button", { name: "Copiado!" })).toBeNull();
	});

	it("selects the code and shows the Ctrl+C hint when the clipboard fails", async () => {
		getInviteMock.mockResolvedValue(activeState());
		copyTextMock.mockResolvedValue(false);
		const user = renderDialog();
		await loadedCode();

		await user.click(screen.getByRole("button", { name: "Copiar código" }));

		expect(await screen.findByText(COPY_FALLBACK)).toBeTruthy();
		expect(window.getSelection()?.toString()).toBe("K7M-3QX");
		expect(screen.queryByRole("button", { name: "Copiado!" })).toBeNull();
	});

	it("selects the link field when copying the link fails", async () => {
		getInviteMock.mockResolvedValue(activeState());
		copyTextMock.mockResolvedValue(false);
		const user = renderDialog();
		await loadedCode();

		await user.click(screen.getByRole("button", { name: "Copiar link" }));

		expect(copyTextMock).toHaveBeenCalledWith(inviteLink("K7M3QX"));
		expect(await screen.findByText(COPY_FALLBACK)).toBeTruthy();
		const input = screen.getByDisplayValue<HTMLInputElement>(inviteLink("K7M3QX"));
		expect(document.activeElement).toBe(input);
		expect(input.selectionStart).toBe(0);
		expect(input.selectionEnd).toBe(input.value.length);
	});

	it("copies the exact invite message", async () => {
		getInviteMock.mockResolvedValue(activeState());
		copyTextMock.mockResolvedValue(true);
		const user = renderDialog();
		await loadedCode();

		await user.click(screen.getByRole("button", { name: "Copiar mensagem de convite" }));

		expect(copyTextMock).toHaveBeenCalledWith(
			`Entra na minha mesa de RPG "A Sala Escura"! Abre este link: ${inviteLink("K7M3QX")} — ou, no app, usa o código K7M-3QX. Vale até ${formatDayMonth(EXPIRES)}.`,
		);
	});
});

describe("'Gerar código novo'", () => {
	it("asks for confirmation, then shows the new code", async () => {
		getInviteMock.mockResolvedValue(activeState());
		createInviteMock.mockResolvedValue({
			code: "PQR7WX",
			createdAt: EXPIRES,
			expiresAt: EXPIRES + 1000,
		});
		const user = renderDialog();
		await loadedCode();

		await user.click(screen.getByRole("button", { name: "Gerar código novo" }));
		const confirm = await screen.findByRole("alertdialog");
		expect(within(confirm).getByText("Gerar um código novo?")).toBeTruthy();
		expect(
			within(confirm).getByText(
				"O código K7M-3QX para de funcionar e um novo é criado, válido por 7 dias. Quem já entrou continua na mesa.",
			),
		).toBeTruthy();
		expect(within(confirm).getByRole("button", { name: "Manter código atual" })).toBeTruthy();
		expect(createInviteMock).not.toHaveBeenCalled();

		await user.click(within(confirm).getByRole("button", { name: "Gerar código novo" }));

		expect(await screen.findByText("PQR-7WX")).toBeTruthy();
		expect(createInviteMock).toHaveBeenCalledWith(TABLE_ID);
		expect(screen.getByText("2 de 6 vagas de jogador ocupadas.")).toBeTruthy();
	});

	it("keeps the old code and shows the error when generating fails", async () => {
		getInviteMock.mockResolvedValue(activeState());
		createInviteMock.mockRejectedValue(new ApiError("network"));
		const user = renderDialog();
		await loadedCode();

		await user.click(screen.getByRole("button", { name: "Gerar código novo" }));
		const confirm = await screen.findByRole("alertdialog");
		await user.click(within(confirm).getByRole("button", { name: "Gerar código novo" }));

		expect(await screen.findByText(UPDATE_ERROR)).toBeTruthy();
		expect(screen.getByText("K7M-3QX")).toBeTruthy();
	});
});

describe("'Revogar convite'", () => {
	it("asks for confirmation, then goes back to 'Gerar convite'", async () => {
		getInviteMock.mockResolvedValue(activeState());
		revokeInviteMock.mockResolvedValue({ revoked: true });
		const user = renderDialog();
		await loadedCode();

		await user.click(screen.getByRole("button", { name: "Revogar convite" }));
		const confirm = await screen.findByRole("alertdialog");
		expect(within(confirm).getByText("Revogar o convite?")).toBeTruthy();
		expect(
			within(confirm).getByText(
				"O código K7M-3QX e o link param de funcionar na hora. Quem já entrou continua na mesa.",
			),
		).toBeTruthy();
		expect(revokeInviteMock).not.toHaveBeenCalled();

		await user.click(within(confirm).getByRole("button", { name: "Revogar convite" }));

		expect(await screen.findByRole("button", { name: "Gerar convite" })).toBeTruthy();
		expect(revokeInviteMock).toHaveBeenCalledWith(TABLE_ID);
		expect(screen.queryByText("K7M-3QX")).toBeNull();
	});

	it("does nothing when the GM keeps the invite", async () => {
		getInviteMock.mockResolvedValue(activeState());
		const user = renderDialog();
		await loadedCode();

		await user.click(screen.getByRole("button", { name: "Revogar convite" }));
		const confirm = await screen.findByRole("alertdialog");
		await user.click(within(confirm).getByRole("button", { name: "Manter convite" }));

		expect(revokeInviteMock).not.toHaveBeenCalled();
		expect(screen.getByText("K7M-3QX")).toBeTruthy();
	});

	it("keeps the invite on screen and shows the error when revoking fails", async () => {
		getInviteMock.mockResolvedValue(activeState());
		revokeInviteMock.mockRejectedValue(new ApiError("network"));
		const user = renderDialog();
		await loadedCode();

		await user.click(screen.getByRole("button", { name: "Revogar convite" }));
		const confirm = await screen.findByRole("alertdialog");
		await user.click(within(confirm).getByRole("button", { name: "Revogar convite" }));

		expect(await screen.findByText(UPDATE_ERROR)).toBeTruthy();
		expect(screen.getByText("K7M-3QX")).toBeTruthy();
	});
});

describe("InviteDialog when the invite cannot be read (WR-54)", () => {
	const LOAD_ERROR = "Não foi possível carregar o convite. Verifique sua internet e tente de novo.";

	it("offers only 'Tentar de novo', never 'Gerar convite', and loads again on click", async () => {
		getInviteMock.mockRejectedValueOnce(new ApiError("network")).mockResolvedValue(activeState());
		const user = renderDialog();

		expect(await screen.findByText(LOAD_ERROR)).toBeTruthy();
		expect(screen.queryByRole("button", { name: "Gerar convite" })).toBeNull();
		expect(createInviteMock).not.toHaveBeenCalled();

		await user.click(screen.getByRole("button", { name: "Tentar de novo" }));

		expect(await loadedCode()).toBeTruthy();
		expect(screen.queryByText(LOAD_ERROR)).toBeNull();
		expect(getInviteMock).toHaveBeenCalledTimes(2);
		expect(createInviteMock).not.toHaveBeenCalled();
	});
});
