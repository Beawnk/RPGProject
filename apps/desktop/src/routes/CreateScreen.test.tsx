import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, createDevice, createTable } from "@/services/api";
import { makeStore } from "@/store/store";
import { strings } from "@/strings";
import { firstControl, readAppMenu } from "@/test/menu";
import { CreateScreen } from "./CreateScreen";

vi.mock("@/services/api", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/services/api")>();
	return {
		...actual,
		createDevice: vi.fn(),
		createTable: vi.fn(),
		getMe: vi.fn(),
		getSnapshot: vi.fn(),
	};
});

const createDeviceMock = vi.mocked(createDevice);
const createTableMock = vi.mocked(createTable);

const NETWORK = "Sem conexão com o servidor. Verifique sua internet e tente de novo.";

function renderScreen() {
	const router = createMemoryRouter(
		[
			{ path: "/criar", element: <CreateScreen /> },
			{ path: "/mesa/:tableId", element: <p data-testid="table-screen" /> },
		],
		{ initialEntries: ["/criar"] },
	);
	render(
		<Provider store={makeStore()}>
			<RouterProvider router={router} />
		</Provider>,
	);
	return { router, user: userEvent.setup() };
}

function tableNameInput() {
	return screen.getByLabelText(strings.create.tableNameLabel);
}

function displayNameInput() {
	return screen.getByLabelText(strings.identity.nameLabel);
}

function submitButton() {
	return screen.getByRole("button", { name: /Criar mesa|Criando…/ });
}

beforeEach(() => {
	createDeviceMock.mockReset();
	createTableMock.mockReset();
	createDeviceMock.mockResolvedValue({ deviceId: "dev-1", displayName: "Bea", token: "tok" });
});

describe("CreateScreen (S3 Criar mesa)", () => {
	it("has the ⋯ as its first control, and still takes no focus when it opens (Phase 2.2 D-04)", async () => {
		const { user } = renderScreen();
		expect(document.body).toHaveFocus();
		expect(firstControl()).toHaveAccessibleName("Mais opções");
		expect(await readAppMenu(user)).toEqual(["Enfeites"]);
	});

	it("asks for a table name when it is empty", async () => {
		const { user } = renderScreen();
		await user.type(displayNameInput(), "Bea");
		await user.click(submitButton());

		expect(await screen.findByText("Dê um nome para a mesa.")).toBeInTheDocument();
		expect(tableNameInput()).toHaveAttribute("aria-invalid", "true");
		expect(tableNameInput()).toHaveFocus();
		expect(tableNameInput()).toHaveAccessibleDescription(/Dê um nome para a mesa\./);
		expect(createDeviceMock).not.toHaveBeenCalled();
		expect(createTableMock).not.toHaveBeenCalled();
	});

	it("asks for the person's name when there is no identity yet", async () => {
		const { user } = renderScreen();
		await user.type(tableNameInput(), "A Sala Escura");
		await user.click(submitButton());

		expect(
			await screen.findByText("Escreva um nome para o grupo reconhecer você."),
		).toBeInTheDocument();
		expect(displayNameInput()).toHaveAttribute("aria-invalid", "true");
		expect(displayNameInput()).toHaveFocus();
		expect(createDeviceMock).not.toHaveBeenCalled();
	});

	it("never uses browser-native required bubbles", () => {
		renderScreen();
		expect(tableNameInput()).not.toBeRequired();
		expect(displayNameInput()).not.toBeRequired();
	});

	it("shows the server copy on a network failure and keeps what was typed", async () => {
		createDeviceMock.mockRejectedValue(new ApiError("network"));
		const { user } = renderScreen();
		await user.type(tableNameInput(), "A Sala Escura");
		await user.type(displayNameInput(), "Bea");
		await user.click(submitButton());

		expect(await screen.findByText(NETWORK)).toBeInTheDocument();
		expect(tableNameInput()).toHaveValue("A Sala Escura");
		expect(displayNameInput()).toHaveValue("Bea");
		expect(submitButton()).toBeEnabled();
	});

	it("translates a server error code to pt-BR", async () => {
		createTableMock.mockRejectedValue(new ApiError("rate_limited"));
		const { user } = renderScreen();
		await user.type(tableNameInput(), "A Sala Escura");
		await user.type(displayNameInput(), "Bea");
		await user.click(submitButton());

		expect(
			await screen.findByText("Muitas tentativas seguidas. Espere um minuto e tente de novo."),
		).toBeInTheDocument();
		expect(tableNameInput()).toHaveValue("A Sala Escura");
	});

	it("disables the button and shows 'Criando…' while submitting", async () => {
		createTableMock.mockReturnValue(new Promise(() => {}));
		const { user } = renderScreen();
		await user.type(tableNameInput(), "A Sala Escura");
		await user.type(displayNameInput(), "Bea");
		await user.click(submitButton());

		await waitFor(() => expect(submitButton()).toBeDisabled());
		expect(submitButton()).toHaveTextContent("Criando…");
	});

	it("reuses the same clientCmdId when retrying after a failure", async () => {
		createTableMock
			.mockRejectedValueOnce(new ApiError("network"))
			.mockResolvedValueOnce({ tableId: "table-1" });
		const { user, router } = renderScreen();
		await user.type(tableNameInput(), "A Sala Escura");
		await user.type(displayNameInput(), "Bea");
		await user.click(submitButton());
		expect(await screen.findByText(NETWORK)).toBeInTheDocument();

		await user.click(submitButton());
		await screen.findByTestId("table-screen");

		expect(createTableMock).toHaveBeenCalledTimes(2);
		const firstId = createTableMock.mock.calls[0]?.[1];
		const secondId = createTableMock.mock.calls[1]?.[1];
		expect(firstId).toBeTruthy();
		expect(secondId).toBe(firstId);
		expect(router.state.location.pathname).toBe("/mesa/table-1");
	});
});
