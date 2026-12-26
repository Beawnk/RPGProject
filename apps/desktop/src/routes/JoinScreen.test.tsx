import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { tokenKey } from "@/platform/browser";
import type { CodePreview } from "@rpg/core";
import {
	ApiError,
	createDevice,
	getMe,
	joinInvite,
	previewInvite,
	renameDevice,
} from "@/services/api";
import { makeStore } from "@/store/store";
import { strings } from "@/strings";
import { firstControl, readAppMenu } from "@/test/menu";
import { JoinRoute, JoinScreen } from "./JoinScreen";

vi.mock("@/services/api", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/services/api")>();
	return {
		...actual,
		createDevice: vi.fn(),
		getMe: vi.fn(),
		joinInvite: vi.fn(),
		previewInvite: vi.fn(),
		renameDevice: vi.fn(),
	};
});

const createDeviceMock = vi.mocked(createDevice);
const getMeMock = vi.mocked(getMe);
const joinInviteMock = vi.mocked(joinInvite);
const previewInviteMock = vi.mocked(previewInvite);
const renameDeviceMock = vi.mocked(renameDevice);

const NETWORK = "Sem conexão com o servidor. Verifique sua internet e tente de novo.";
const FORMAT =
	"O código tem 6 letras e números, como K7M-3QX. Os códigos não usam 0, O, 1, I nem L.";
const EXPIRES = new Date(2026, 11, 22, 14, 30).getTime();

function renderScreen(path = "/entrar") {
	const router = createMemoryRouter(
		[
			{ path: "/entrar", element: <JoinScreen /> },
			{ path: "/entrar/:code", element: <JoinScreen /> },
			{ path: "/mesa/:tableId", element: <p data-testid="table-screen" /> },
			{ path: "/", element: <p data-testid="start" /> },
		],
		{ initialEntries: [path] },
	);
	const view = render(
		<Provider store={makeStore()}>
			<RouterProvider router={router} />
		</Provider>,
	);
	return { router, user: userEvent.setup(), container: view.container };
}

/** A stored token + getMe answer: the device already has a name. */
function knownDevice(displayName = "Ana") {
	localStorage.setItem(tokenKey(location.host), "stored-token");
	getMeMock.mockResolvedValue({ deviceId: "dev-ana", displayName });
}

const codeInput = () => screen.getByLabelText(strings.join.codeLabel);
const nameInput = () => screen.getByLabelText(strings.identity.nameLabel);
const submitButton = () => screen.getByRole("button", { name: /Entrar na mesa|Entrando…/ });
const skeleton = (container: HTMLElement) => container.querySelector('[data-slot="skeleton"]');

beforeEach(() => {
	createDeviceMock.mockReset();
	getMeMock.mockReset();
	joinInviteMock.mockReset();
	previewInviteMock.mockReset();
	renameDeviceMock.mockReset();
	createDeviceMock.mockResolvedValue({ deviceId: "dev-1", displayName: "Ana", token: "tok" });
	previewInviteMock.mockResolvedValue({
		kind: "invite",
		tableName: "A Sala Escura",
		gmName: "Bea",
		status: "ok",
		expiresAt: EXPIRES,
	});
});

describe("JoinScreen (S2 Entrar numa mesa)", () => {
	it("shows the code as typed in the XXX-XXX form", async () => {
		const { user } = renderScreen();
		await user.type(codeInput(), "k7m 3q");
		expect(codeInput()).toHaveValue("K7M-3Q");
		expect(previewInviteMock).not.toHaveBeenCalled();
	});

	it("extracts the code from a pasted link", async () => {
		const { user } = renderScreen();
		await user.click(codeInput());
		await user.paste("https://rpgmesa.bsineleck.workers.dev/#/entrar/K7M3QX");
		expect(codeInput()).toHaveValue("K7M-3QX");
	});

	it("extracts the code from the app's whole invite message (WR-57)", async () => {
		const { user } = renderScreen();
		await user.click(codeInput());
		await user.paste(
			strings.invite.message({
				tableName: "A Sala Escura",
				link: "https://rpgmesa.bsineleck.workers.dev/#/entrar/K7M3QX",
				code: "K7M-3QX",
				date: "22 de dezembro",
			}),
		);
		expect(codeInput()).toHaveValue("K7M-3QX");
		expect(screen.queryByText(FORMAT)).toBeNull();
		expect(previewInviteMock).toHaveBeenCalledWith("K7M3QX");
	});

	it("shows a Skeleton while the preview loads, then who invited you", async () => {
		let resolve!: (value: Awaited<ReturnType<typeof previewInvite>>) => void;
		previewInviteMock.mockReturnValue(new Promise((r) => (resolve = r)));
		const { user, container } = renderScreen();
		await user.type(codeInput(), "k7m3qx");

		expect(previewInviteMock).toHaveBeenCalledWith("K7M3QX");
		expect(skeleton(container)).not.toBeNull();

		resolve({
			kind: "invite",
			tableName: "A Sala Escura",
			gmName: "Bea",
			status: "ok",
			expiresAt: EXPIRES,
		});
		const card = await screen.findByTestId("invite-preview");
		expect(card).toHaveTextContent("Bea convidou você para a mesa A Sala Escura.");
		expect(skeleton(container)).toBeNull();
	});

	it("explains an expired invite with its date before the name is typed", async () => {
		previewInviteMock.mockResolvedValue({
			kind: "invite",
			tableName: "A Sala Escura",
			gmName: "Bea",
			status: "expired",
			expiresAt: EXPIRES,
		});
		const { user } = renderScreen();
		await user.type(codeInput(), "K7M3QX");
		expect(
			await screen.findByText(
				"Este convite venceu em 22 de dezembro. Peça um código novo para quem mestra a mesa.",
			),
		).toBeInTheDocument();
		expect(nameInput()).toHaveValue("");
	});

	it("explains revoked, full and unknown codes", async () => {
		previewInviteMock.mockResolvedValueOnce({
			kind: "invite",
			tableName: "A Sala Escura",
			gmName: "Bea",
			status: "full",
			expiresAt: EXPIRES,
		});
		const { user } = renderScreen();
		await user.type(codeInput(), "K7M3QX");
		expect(
			await screen.findByText(
				"A mesa A Sala Escura já está cheia (6 jogadores). Fale com quem mestra a mesa.",
			),
		).toBeInTheDocument();

		previewInviteMock.mockResolvedValueOnce({
			kind: "invite",
			tableName: "A Sala Escura",
			gmName: "Bea",
			status: "revoked",
			expiresAt: EXPIRES,
		});
		await user.clear(codeInput());
		await user.type(codeInput(), "K7M3QY");
		expect(
			await screen.findByText(
				"Este convite foi cancelado. Peça um código novo para quem mestra a mesa.",
			),
		).toBeInTheDocument();

		previewInviteMock.mockRejectedValueOnce(new ApiError("invite_not_found"));
		await user.clear(codeInput());
		await user.type(codeInput(), "K7M3QZ");
		expect(
			await screen.findByText(
				"Não encontramos uma mesa com o código K7M-3QZ. Confira se digitou certo: os códigos não usam 0, O, 1, I nem L.",
			),
		).toBeInTheDocument();
	});

	it("explains too many attempts and a missing server", async () => {
		previewInviteMock.mockRejectedValueOnce(new ApiError("rate_limited"));
		const { user } = renderScreen();
		await user.type(codeInput(), "K7M3QX");
		expect(
			await screen.findByText("Muitas tentativas seguidas. Espere um minuto e tente de novo."),
		).toBeInTheDocument();

		previewInviteMock.mockRejectedValueOnce(new ApiError("network"));
		await user.clear(codeInput());
		await user.type(codeInput(), "K7M3QY");
		expect(await screen.findByText(NETWORK)).toBeInTheDocument();
	});

	it("shows the format error for a code with O and keeps the typed text", async () => {
		const { user } = renderScreen();
		await user.type(codeInput(), "K7O3QX");
		expect(codeInput()).toHaveValue("K7O-3QX");
		expect(await screen.findByText(FORMAT)).toBeInTheDocument();
		expect(codeInput()).toHaveAttribute("aria-invalid", "true");
		expect(previewInviteMock).not.toHaveBeenCalled();
	});

	it("arriving by link fills the code, fetches the preview and focuses the name field", async () => {
		renderScreen("/entrar/K7M3QX");
		expect(codeInput()).toHaveValue("K7M-3QX");
		await screen.findByTestId("invite-preview");
		expect(previewInviteMock).toHaveBeenCalledWith("K7M3QX");
		await waitFor(() => expect(nameInput()).toHaveFocus());
		expect(screen.queryByRole("link", { name: strings.common.back })).toBeNull();
	});

	it("arriving by link with a known name focuses the button", async () => {
		knownDevice("Ana");
		renderScreen("/entrar/K7M3QX");
		expect(await screen.findByText("Ana")).toBeInTheDocument();
		await waitFor(() => expect(submitButton()).toHaveFocus());
	});

	it("has the ⋯ as its first control, and the focus still starts in the code (Phase 2.2 D-04)", async () => {
		const { user } = renderScreen();
		await waitFor(() => expect(codeInput()).toHaveFocus());
		expect(firstControl()).toHaveAccessibleName("Mais opções");
		expect(await readAppMenu(user)).toEqual(["Enfeites"]);
	});

	it("without a code focuses the code field and offers Voltar", async () => {
		renderScreen();
		await waitFor(() => expect(codeInput()).toHaveFocus());
		expect(screen.getByRole("link", { name: strings.common.back })).toBeInTheDocument();
	});

	it("partial form: the button stays enabled and the missing name is marked and focused", async () => {
		const { user } = renderScreen();
		await user.type(codeInput(), "K7M3QX");
		expect(submitButton()).toBeEnabled();
		await user.click(submitButton());

		expect(
			await screen.findByText("Escreva um nome para o grupo reconhecer você."),
		).toBeInTheDocument();
		expect(nameInput()).toHaveAttribute("aria-invalid", "true");
		expect(nameInput()).toHaveAccessibleDescription(/Escreva um nome/);
		expect(nameInput()).toHaveFocus();
		expect(joinInviteMock).not.toHaveBeenCalled();
	});

	it("partial form: a missing code is marked and focused", async () => {
		const { user } = renderScreen();
		await user.type(nameInput(), "Ana");
		await user.click(submitButton());
		expect(await screen.findByText(FORMAT)).toBeInTheDocument();
		expect(codeInput()).toHaveAttribute("aria-invalid", "true");
		expect(codeInput()).toHaveFocus();
	});

	it("joins with code and name and opens the table", async () => {
		joinInviteMock.mockResolvedValue({ tableId: "table-1", alreadyMember: false });
		const { user, router } = renderScreen();
		await user.type(codeInput(), "K7M3QX");
		await user.type(nameInput(), "Ana");
		await user.click(submitButton());

		await screen.findByTestId("table-screen");
		expect(createDeviceMock).toHaveBeenCalledWith("Ana");
		expect(joinInviteMock).toHaveBeenCalledWith("K7M3QX");
		expect(router.state.location.pathname).toBe("/mesa/table-1");
	});

	it("opens the table directly when the device is already a member", async () => {
		knownDevice("Ana");
		joinInviteMock.mockResolvedValue({ tableId: "table-1", alreadyMember: true });
		const { user, router } = renderScreen("/entrar/K7M3QX");
		await screen.findByText("Ana");
		await user.click(submitButton());

		await screen.findByTestId("table-screen");
		expect(createDeviceMock).not.toHaveBeenCalled();
		expect(router.state.location.pathname).toBe("/mesa/table-1");
	});

	it("shows 'Entrando…' on a disabled button while joining", async () => {
		joinInviteMock.mockReturnValue(new Promise(() => {}));
		const { user } = renderScreen();
		await user.type(codeInput(), "K7M3QX");
		await user.type(nameInput(), "Ana");
		await user.click(submitButton());
		await waitFor(() => expect(submitButton()).toBeDisabled());
		expect(submitButton()).toHaveTextContent("Entrando…");
	});

	it("shows join errors with the table name and the server copy for a network failure", async () => {
		joinInviteMock.mockRejectedValueOnce(new ApiError("table_full"));
		const { user } = renderScreen();
		await user.type(codeInput(), "K7M3QX");
		await screen.findByTestId("invite-preview");
		await user.type(nameInput(), "Ana");
		await user.click(submitButton());
		expect(
			await screen.findAllByText(
				"A mesa A Sala Escura já está cheia (6 jogadores). Fale com quem mestra a mesa.",
			),
		).not.toHaveLength(0);

		joinInviteMock.mockRejectedValueOnce(new ApiError("network"));
		await user.click(submitButton());
		expect(await screen.findByText(NETWORK)).toBeInTheDocument();
		// The first attempt already created the device, so the name now reads "Você vai entrar como Ana."
		expect(screen.getByText("Ana")).toBeInTheDocument();
		expect(codeInput()).toHaveValue("K7M-3QX");
	});
});

describe("a new invite link while S2 is open (WR-56)", () => {
	it("shows the new code and its preview, not the old ones", async () => {
		previewInviteMock.mockImplementation(async (code) => ({
			kind: "invite",
			tableName: code === "K7M3QX" ? "Mesa antiga" : "Mesa nova",
			gmName: "Bea",
			status: code === "K7M3QX" ? "expired" : "ok",
			expiresAt: EXPIRES,
		}));
		const router = createMemoryRouter(
			[
				{ path: "/entrar", element: <JoinRoute /> },
				{ path: "/entrar/:code", element: <JoinRoute /> },
			],
			{ initialEntries: ["/entrar/K7M3QX"] },
		);
		render(
			<Provider store={makeStore()}>
				<RouterProvider router={router} />
			</Provider>,
		);
		expect(await screen.findByTestId("invite-preview")).toHaveTextContent("Este convite venceu");

		await act(() => router.navigate("/entrar/ABC234"));

		expect(codeInput()).toHaveValue("ABC-234");
		await waitFor(() =>
			expect(screen.getByTestId("invite-preview")).toHaveTextContent(
				"Bea convidou você para a mesa Mesa nova.",
			),
		);
		expect(previewInviteMock).toHaveBeenLastCalledWith("ABC234");
	});
});

describe("JoinScreen with a recovery code (ACCS-05, Phase 2 D-21, D-24)", () => {
	const recovery: CodePreview = {
		kind: "recovery",
		tableName: "A Sala Escura",
		seatName: "Ana",
		status: "ok",
		expiresAt: EXPIRES,
		replacesSeatName: null,
	};
	const recoverButton = () =>
		screen.getByRole("button", { name: /Recuperar meu lugar|Recuperando…/ });
	const nameField = () => screen.queryByLabelText(strings.identity.nameLabel);

	beforeEach(() => {
		previewInviteMock.mockResolvedValue(recovery);
		joinInviteMock.mockResolvedValue({ tableId: "table-1", alreadyMember: false });
	});

	it("always says that the field takes a recovery code too", () => {
		renderScreen();
		const hint = "Recebeu um código de recuperação? Use este mesmo campo.";
		expect(screen.getByText(hint)).toBeInTheDocument();
		expect(codeInput()).toHaveAccessibleDescription(hint);
	});

	it("says whose seat comes back and asks for no name", async () => {
		const { user } = renderScreen();
		expect(nameField()).toBeInTheDocument();
		await user.type(codeInput(), "K7M3QX");
		expect(await screen.findByTestId("invite-preview")).toHaveTextContent(
			"Este código devolve o lugar de Ana na mesa A Sala Escura.",
		);
		expect(nameField()).toBeNull();
		expect(recoverButton()).toBeEnabled();
		expect(screen.queryByRole("button", { name: "Entrar na mesa" })).toBeNull();
	});

	it("a device without identity is created with the seat's name, then opens the table", async () => {
		const { user, router } = renderScreen();
		await user.type(codeInput(), "K7M3QX");
		await screen.findByTestId("invite-preview");
		await user.click(recoverButton());

		await screen.findByTestId("table-screen");
		expect(createDeviceMock).toHaveBeenCalledExactlyOnceWith("Ana");
		expect(joinInviteMock).toHaveBeenCalledExactlyOnceWith("K7M3QX");
		expect(router.state.location.pathname).toBe("/mesa/table-1");
	});

	it("never renames a device that has a name, not even one the screen did not know about", async () => {
		knownDevice("Aninha");
		// The first check gets no answer, so the screen thinks nobody is there until it submits.
		getMeMock.mockRejectedValueOnce(new ApiError("network"));
		const { user } = renderScreen();
		await user.type(nameInput(), "Outro nome");
		await user.type(codeInput(), "K7M3QX");
		await screen.findByTestId("invite-preview");
		await user.click(recoverButton());

		await screen.findByTestId("table-screen");
		expect(renameDeviceMock).not.toHaveBeenCalled();
		expect(createDeviceMock).not.toHaveBeenCalled();
	});

	it("a name being changed for an invite is not saved by a recovery", async () => {
		knownDevice("Aninha");
		const { user } = renderScreen();
		await user.click(await screen.findByRole("button", { name: strings.identity.changeName }));
		await user.type(nameInput(), " da Silva");
		await user.type(codeInput(), "K7M3QX");
		await screen.findByTestId("invite-preview");
		await user.click(recoverButton());

		await screen.findByTestId("table-screen");
		expect(renameDeviceMock).not.toHaveBeenCalled();
	});

	it("a click before the preview waits for it, and only then knows what to do", async () => {
		let resolve!: (value: CodePreview) => void;
		previewInviteMock.mockReturnValue(new Promise((r) => (resolve = r)));
		const { user } = renderScreen();
		await user.type(codeInput(), "K7M3QX");
		await user.type(nameInput(), "Digitado antes");
		await user.click(submitButton());
		expect(submitButton()).toBeDisabled();
		expect(createDeviceMock).not.toHaveBeenCalled();
		expect(joinInviteMock).not.toHaveBeenCalled();

		await act(async () => resolve(recovery));
		await screen.findByTestId("table-screen");
		expect(createDeviceMock).toHaveBeenCalledExactlyOnceWith("Ana");
	});

	it("without a preview nothing is sent: the click asks for it again", async () => {
		previewInviteMock.mockRejectedValue(new ApiError("network"));
		const { user } = renderScreen();
		await user.type(codeInput(), "K7M3QX");
		await screen.findByText(NETWORK);
		await user.type(nameInput(), "Ana Paula");
		await user.click(submitButton());
		await waitFor(() => expect(submitButton()).toBeEnabled());
		expect(previewInviteMock).toHaveBeenCalledTimes(2);
		expect(createDeviceMock).not.toHaveBeenCalled();
		expect(joinInviteMock).not.toHaveBeenCalled();

		previewInviteMock.mockResolvedValue(recovery);
		await user.click(submitButton());
		await screen.findByTestId("table-screen");
		expect(createDeviceMock).toHaveBeenCalledExactlyOnceWith("Ana");
	});

	it("a click for a code that changed meanwhile sends neither", async () => {
		const answers: ((value: CodePreview) => void)[] = [];
		previewInviteMock.mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
		const { user } = renderScreen();
		await user.type(codeInput(), "K7M3QX");
		await user.click(submitButton());
		await user.clear(codeInput());
		await user.type(codeInput(), "ABC234");
		await act(async () => answers[0]!(recovery));
		await waitFor(() => expect(submitButton()).toBeEnabled());
		expect(createDeviceMock).not.toHaveBeenCalled();
		expect(joinInviteMock).not.toHaveBeenCalled();
	});

	it.each([
		["expired", "Este código de recuperação venceu. Peça um novo para quem mestra a mesa."],
		[
			"used",
			"Este código de recuperação já foi usado. Se não foi você, fale com quem mestra a mesa.",
		],
		["revoked", "Este código de recuperação foi cancelado. Peça um novo para quem mestra a mesa."],
	] as const)("a code that is %s explains itself and cannot be sent", async (status, text) => {
		previewInviteMock.mockResolvedValue({ ...recovery, status });
		const { user } = renderScreen();
		await user.type(codeInput(), "K7M3QX");
		expect(await screen.findByTestId("invite-preview")).toHaveTextContent(text);
		expect(recoverButton()).toBeDisabled();
	});

	it("by link, the focus goes on to the button once no name is asked for", async () => {
		renderScreen("/entrar/K7M3QX");
		await screen.findByTestId("invite-preview");
		await waitFor(() => expect(recoverButton()).toHaveFocus());
	});

	it("a code nobody issued explains itself and cannot be sent", async () => {
		previewInviteMock.mockRejectedValue(new ApiError("invite_not_found"));
		const { user } = renderScreen();
		await user.type(codeInput(), "K7M3QX");
		expect(await screen.findByTestId("invite-preview")).toHaveTextContent(
			"Não encontramos uma mesa com o código K7M-3QX. Confira se digitou certo: os códigos não usam 0, O, 1, I nem L.",
		);
		expect(submitButton()).toBeDisabled();
		await user.type(codeInput(), "{Enter}");
		expect(previewInviteMock).toHaveBeenCalledTimes(1);
		expect(joinInviteMock).not.toHaveBeenCalled();

		previewInviteMock.mockResolvedValue(recovery);
		await user.clear(codeInput());
		await user.type(codeInput(), "ABC234");
		await waitFor(() => expect(recoverButton()).toBeEnabled());
	});

	it("says that the seat created later leaves the list, with both names isolated", async () => {
		previewInviteMock.mockResolvedValue({ ...recovery, replacesSeatName: "Aninha" });
		const { user } = renderScreen();
		await user.type(codeInput(), "K7M3QX");
		const card = await screen.findByTestId("invite-preview");
		expect(card).toHaveTextContent(
			"Você volta a ser Ana, com seu histórico. O lugar que você criou depois (Aninha) sai da lista de participantes.",
		);
		const names = [...card.querySelectorAll("strong > bdi")].map((name) => name.textContent);
		expect(names).toEqual(["Ana", "A Sala Escura", "Ana", "Aninha"]);
	});

	it("has no second line when this device has no later seat at the table", async () => {
		const { user } = renderScreen();
		await user.type(codeInput(), "K7M3QX");
		const card = await screen.findByTestId("invite-preview");
		expect(card).not.toHaveTextContent("Você volta a ser");
	});

	it("tells a known device as whom it comes back", async () => {
		knownDevice("Aninha");
		const { user } = renderScreen();
		await user.type(codeInput(), "K7M3QX");
		const name = await screen.findByText("Aninha");
		expect(name.closest("p")).toHaveTextContent("Você vai voltar como Aninha.");
		expect(name.tagName).toBe("BDI");
		expect(name.parentElement?.tagName).toBe("STRONG");
		expect(screen.getByRole("button", { name: strings.identity.changeName })).toBeInTheDocument();
		expect(nameField()).toBeNull();
	});

	it("a device without identity is not told a name before it has one", async () => {
		const { user } = renderScreen();
		await user.type(codeInput(), "K7M3QX");
		await screen.findByTestId("invite-preview");
		expect(screen.queryByText(/Você vai voltar como/)).toBeNull();
		expect(screen.queryByRole("button", { name: strings.identity.changeName })).toBeNull();
	});

	it("'Trocar nome' on the recovery card renames the device, then recovers", async () => {
		knownDevice("Aninha");
		renameDeviceMock.mockResolvedValue({ deviceId: "dev-ana", displayName: "Ana Paula" });
		const { user } = renderScreen();
		await user.type(codeInput(), "K7M3QX");
		await user.click(await screen.findByRole("button", { name: strings.identity.changeName }));
		expect(nameInput()).toHaveValue("Aninha");
		expect(nameInput()).toHaveFocus();
		expect(renameDeviceMock).not.toHaveBeenCalled();
		await user.clear(nameInput());
		await user.type(nameInput(), "Ana Paula");
		await user.click(recoverButton());

		await screen.findByTestId("table-screen");
		expect(renameDeviceMock).toHaveBeenCalledExactlyOnceWith("Ana Paula");
		expect(renameDeviceMock.mock.invocationCallOrder[0]!).toBeLessThan(
			joinInviteMock.mock.invocationCallOrder[0]!,
		);
	});

	it("an emptied name or a rename that fails sends nothing", async () => {
		knownDevice("Aninha");
		renameDeviceMock.mockRejectedValue(new ApiError("network"));
		const { user } = renderScreen();
		await user.type(codeInput(), "K7M3QX");
		await user.click(await screen.findByRole("button", { name: strings.identity.changeName }));
		await user.clear(nameInput());
		await user.click(recoverButton());
		expect(await screen.findByText(strings.validation.displayNameEmpty)).toBeInTheDocument();
		expect(renameDeviceMock).not.toHaveBeenCalled();
		expect(joinInviteMock).not.toHaveBeenCalled();

		await user.type(nameInput(), "Ana Paula");
		await user.click(recoverButton());
		expect(await screen.findByText(strings.nameDialog.saveError)).toBeInTheDocument();
		expect(joinInviteMock).not.toHaveBeenCalled();
		expect(recoverButton()).toBeEnabled();
	});

	it("a name change asked for one code is over when the code changes", async () => {
		knownDevice("Aninha");
		const { user } = renderScreen();
		await user.type(codeInput(), "K7M3QX");
		await user.click(await screen.findByRole("button", { name: strings.identity.changeName }));
		await user.clear(codeInput());
		await user.type(codeInput(), "ABC234");
		await screen.findByTestId("invite-preview");

		// The field does not come back by itself and take the focus from whoever is typing the code.
		expect(codeInput()).toHaveFocus();
		expect(codeInput()).toHaveValue("ABC-234");
		expect(nameField()).toBeNull();
	});

	it("a name typed for an invite that turns out to be a recovery is not saved", async () => {
		knownDevice("Aninha");
		previewInviteMock.mockRejectedValueOnce(new ApiError("network"));
		const { user } = renderScreen();
		await user.type(codeInput(), "K7M3QX");
		await screen.findByText(NETWORK);
		await user.click(await screen.findByRole("button", { name: strings.identity.changeName }));
		await user.type(nameInput(), " da Silva");
		await user.click(submitButton());

		await screen.findByTestId("table-screen");
		expect(renameDeviceMock).not.toHaveBeenCalled();
	});

	it("shows 'Recuperando…' on a disabled button while it sends", async () => {
		joinInviteMock.mockReturnValue(new Promise(() => {}));
		const { user } = renderScreen();
		await user.type(codeInput(), "K7M3QX");
		await screen.findByTestId("invite-preview");
		await user.click(recoverButton());
		await waitFor(() => expect(recoverButton()).toBeDisabled());
		expect(recoverButton()).toHaveTextContent("Recuperando…");
	});

	it("shows a refusal or a lost connection under the field and works again", async () => {
		joinInviteMock
			.mockRejectedValueOnce(new ApiError("forbidden"))
			.mockRejectedValueOnce(new ApiError("network"));
		const { user } = renderScreen();
		await user.type(codeInput(), "K7M3QX");
		await screen.findByTestId("invite-preview");

		await user.click(recoverButton());
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Você não pode fazer isso nesta mesa.",
		);
		expect(codeInput()).toHaveAccessibleDescription(/Você não pode fazer isso nesta mesa\./);
		expect(recoverButton()).toBeEnabled();

		await user.click(recoverButton());
		expect(await screen.findByText(NETWORK)).toBeInTheDocument();
		expect(recoverButton()).toBeEnabled();

		await user.click(recoverButton());
		await screen.findByTestId("table-screen");
		expect(joinInviteMock).toHaveBeenCalledTimes(3);
	});

	const invite: CodePreview = {
		kind: "invite",
		tableName: "Mesa nova",
		gmName: "Bea",
		status: "ok",
		expiresAt: EXPIRES,
	};

	it("an invite code typed after a recovery code brings the invite form back", async () => {
		const { user } = renderScreen();
		await user.type(codeInput(), "K7M3QX");
		await screen.findByTestId("invite-preview");
		expect(nameField()).toBeNull();

		previewInviteMock.mockResolvedValue(invite);
		await user.clear(codeInput());
		await user.type(codeInput(), "ABC234");

		expect(await screen.findByTestId("invite-preview")).toHaveTextContent(
			"Bea convidou você para a mesa Mesa nova.",
		);
		expect(nameInput()).toBeInTheDocument();
		expect(submitButton()).toHaveTextContent("Entrar na mesa");
		expect(screen.queryByRole("button", { name: "Recuperar meu lugar" })).toBeNull();
	});

	it("ignores a preview of the first code that arrives late", async () => {
		let resolveFirst!: (value: CodePreview) => void;
		previewInviteMock
			.mockReturnValueOnce(new Promise((resolve) => (resolveFirst = resolve)))
			.mockResolvedValue(invite);
		const { user } = renderScreen();
		await user.type(codeInput(), "K7M3QX");
		await user.clear(codeInput());
		await user.type(codeInput(), "ABC234");
		await screen.findByTestId("invite-preview");
		await act(async () => resolveFirst(recovery));

		expect(screen.getByTestId("invite-preview")).toHaveTextContent("Mesa nova");
		expect(nameInput()).toBeInTheDocument();
		expect(submitButton()).toHaveTextContent("Entrar na mesa");
	});
});
