import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRef, useState } from "react";
import { Provider } from "react-redux";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { tokenKey } from "@/platform/browser";
import { CreateScreen } from "@/routes/CreateScreen";
import { JoinScreen } from "@/routes/JoinScreen";
import {
	ApiError,
	createTable,
	getMe,
	joinInvite,
	previewInvite,
	renameDevice,
} from "@/services/api";
import { loadIdentity } from "@/store/identitySlice";
import { makeStore } from "@/store/store";
import { strings } from "@/strings";
import { NameDialog } from "./NameDialog";
import { NameLine } from "./NameLine";

vi.mock("@/services/api", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/services/api")>();
	return {
		...actual,
		getMe: vi.fn(),
		getMyTables: vi.fn(() => Promise.resolve({ tables: [], moved: [] })),
		createTable: vi.fn(),
		joinInvite: vi.fn(),
		previewInvite: vi.fn(),
		renameDevice: vi.fn(),
	};
});

const getMeMock = vi.mocked(getMe);
const createTableMock = vi.mocked(createTable);
const renameDeviceMock = vi.mocked(renameDevice);
const joinInviteMock = vi.mocked(joinInvite);
const previewInviteMock = vi.mocked(previewInvite);

/** A store whose device is already known as `displayName`. */
function storeWithName(displayName = "Bea") {
	const store = makeStore();
	store.dispatch(loadIdentity.fulfilled({ deviceId: "dev-bea", displayName }, "test"));
	return store;
}

function renderDialog(store = storeWithName()) {
	const onOpenChange = vi.fn();
	render(
		<Provider store={store}>
			<NameDialog open onOpenChange={onOpenChange} />
		</Provider>,
	);
	return { store, onOpenChange, user: userEvent.setup() };
}

const nameInput = () => screen.getByRole("textbox", { name: strings.identity.nameLabel });
const saveButton = () => screen.getByRole("button", { name: /Salvar nome|Salvando…/ });

beforeEach(() => {
	getMeMock.mockReset();
	createTableMock.mockReset();
	renameDeviceMock.mockReset();
	joinInviteMock.mockReset();
	previewInviteMock.mockReset();
});

describe("NameDialog (D2 Seu nome)", () => {
	it("opens prefilled with the current name and explains where it changes", () => {
		renderDialog();

		expect(screen.getByRole("dialog", { name: strings.nameDialog.title })).toBeInTheDocument();
		expect(nameInput()).toHaveValue("Bea");
		expect(nameInput()).toHaveAttribute("maxLength", "32");
		expect(screen.getByText(strings.nameDialog.body)).toBeInTheDocument();
	});

	it("saves the new name, updates the identity and closes", async () => {
		renameDeviceMock.mockResolvedValue({ deviceId: "dev-bea", displayName: "Bia" });
		const { store, onOpenChange, user } = renderDialog();

		await user.clear(nameInput());
		await user.type(nameInput(), "Bia");
		await user.click(saveButton());

		await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
		expect(renameDeviceMock).toHaveBeenCalledWith("Bia");
		expect(store.getState().identity.displayName).toBe("Bia");
	});

	it("asks for a name when the field is empty, without calling the server", async () => {
		const { onOpenChange, user } = renderDialog();

		await user.clear(nameInput());
		await user.click(saveButton());

		expect(await screen.findByText(strings.validation.displayNameEmpty)).toBeInTheDocument();
		expect(nameInput()).toHaveAttribute("aria-invalid", "true");
		expect(nameInput()).toHaveFocus();
		expect(renameDeviceMock).not.toHaveBeenCalled();
		expect(onOpenChange).not.toHaveBeenCalled();
	});

	it("keeps the dialog open with the typed text when saving fails", async () => {
		renameDeviceMock.mockRejectedValue(new ApiError("network"));
		const { store, onOpenChange, user } = renderDialog();

		await user.clear(nameInput());
		await user.type(nameInput(), "Bia");
		await user.click(saveButton());

		expect(await screen.findByText(strings.nameDialog.saveError)).toBeInTheDocument();
		expect(nameInput()).toHaveValue("Bia");
		expect(saveButton()).toBeEnabled();
		expect(onOpenChange).not.toHaveBeenCalled();
		expect(store.getState().identity.displayName).toBe("Bea");
	});

	it("shows 'Salvando…' on a disabled button while saving", async () => {
		renameDeviceMock.mockReturnValue(new Promise(() => {}));
		const { user } = renderDialog();

		await user.click(saveButton());

		await waitFor(() => expect(saveButton()).toBeDisabled());
		expect(saveButton()).toHaveTextContent(strings.nameDialog.saving);
	});

	it("'Manter nome atual' closes without calling the server", async () => {
		const { onOpenChange, user } = renderDialog();

		await user.click(screen.getByRole("button", { name: strings.nameDialog.keep }));

		expect(onOpenChange).toHaveBeenCalledWith(false);
		expect(renameDeviceMock).not.toHaveBeenCalled();
	});
});

/** NameLine inside a minimal form, the way S2 and S3 use it. */
function LineHarness({ knownName }: { knownName: string | null }) {
	const inputRef = useRef<HTMLInputElement>(null);
	const [editing, setEditing] = useState(false);
	const [value, setValue] = useState("");
	return (
		<NameLine
			knownName={knownName}
			editing={editing}
			onEdit={() => {
				setEditing(true);
				setValue(knownName ?? "");
			}}
			value={value}
			onChange={setValue}
			error={null}
			inputRef={inputRef}
		/>
	);
}

describe("NameLine (S2/S3 name)", () => {
	it("with a known name shows 'Você vai entrar como {nome}.' and 'Trocar nome'", async () => {
		const user = userEvent.setup();
		render(<LineHarness knownName="Ana" />);

		expect(screen.getByText(/Você vai entrar como/)).toHaveTextContent("Você vai entrar como Ana.");
		expect(screen.queryByRole("textbox")).toBeNull();

		await user.click(screen.getByRole("button", { name: strings.identity.changeName }));

		const input = screen.getByLabelText(strings.identity.nameLabel);
		expect(input).toHaveValue("Ana");
		expect(input).toHaveFocus();
	});

	it("without a name shows the field with the helper text", () => {
		render(<LineHarness knownName={null} />);

		expect(screen.getByLabelText(strings.identity.nameLabel)).toBeInTheDocument();
		expect(screen.getByText(strings.identity.nameHelper)).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: strings.identity.changeName })).toBeNull();
	});

	it("S3: a changed name is saved before the table is created", async () => {
		localStorage.setItem(tokenKey(location.host), "stored-token");
		getMeMock.mockResolvedValue({ deviceId: "dev-ana", displayName: "Ana" });
		renameDeviceMock.mockResolvedValue({ deviceId: "dev-ana", displayName: "Aninha" });
		createTableMock.mockResolvedValue({ tableId: "table-1" });
		const router = createMemoryRouter(
			[
				{ path: "/criar", element: <CreateScreen /> },
				{ path: "/mesa/:tableId", element: <p data-testid="table-screen" /> },
			],
			{ initialEntries: ["/criar"] },
		);
		const user = userEvent.setup();
		render(
			<Provider store={makeStore()}>
				<RouterProvider router={router} />
			</Provider>,
		);

		await user.click(await screen.findByRole("button", { name: strings.identity.changeName }));
		const input = screen.getByLabelText(strings.identity.nameLabel);
		await user.clear(input);
		await user.type(input, "Aninha");
		await user.type(screen.getByLabelText(strings.create.tableNameLabel), "A Sala Escura");
		await user.click(screen.getByRole("button", { name: strings.create.submit }));

		await screen.findByTestId("table-screen");
		expect(renameDeviceMock).toHaveBeenCalledWith("Aninha");
		expect(renameDeviceMock.mock.invocationCallOrder[0]).toBeLessThan(
			createTableMock.mock.invocationCallOrder[0]!,
		);
	});

	it("S2: a changed name is saved before joining; a failed save keeps the person on S2", async () => {
		localStorage.setItem(tokenKey(location.host), "stored-token");
		getMeMock.mockResolvedValue({ deviceId: "dev-ana", displayName: "Ana" });
		previewInviteMock.mockResolvedValue({
			kind: "invite",
			tableName: "A Sala Escura",
			gmName: "Bea",
			status: "ok",
			expiresAt: Date.now() + 86_400_000,
		});
		renameDeviceMock
			.mockRejectedValueOnce(new ApiError("network"))
			.mockResolvedValueOnce({ deviceId: "dev-ana", displayName: "Aninha" });
		joinInviteMock.mockResolvedValue({ tableId: "table-1", alreadyMember: false });
		const router = createMemoryRouter(
			[
				{ path: "/entrar/:code", element: <JoinScreen /> },
				{ path: "/mesa/:tableId", element: <p data-testid="table-screen" /> },
			],
			{ initialEntries: ["/entrar/K7M3QX"] },
		);
		const user = userEvent.setup();
		render(
			<Provider store={makeStore()}>
				<RouterProvider router={router} />
			</Provider>,
		);

		await user.click(await screen.findByRole("button", { name: strings.identity.changeName }));
		const input = screen.getByLabelText(strings.identity.nameLabel);
		await user.clear(input);
		await user.type(input, "Aninha");
		await user.click(screen.getByRole("button", { name: strings.join.submit }));

		expect(await screen.findByText(strings.nameDialog.saveError)).toBeInTheDocument();
		expect(joinInviteMock).not.toHaveBeenCalled();
		expect(input).toHaveValue("Aninha");

		await user.click(screen.getByRole("button", { name: strings.join.submit }));
		await screen.findByTestId("table-screen");
		expect(renameDeviceMock).toHaveBeenLastCalledWith("Aninha");
		expect(joinInviteMock).toHaveBeenCalledWith("K7M3QX");
	});
});
