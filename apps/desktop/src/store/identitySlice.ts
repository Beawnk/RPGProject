import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import { normalizeName, type DeviceIdentity } from "@rpg/core";
import { platform } from "@/platform";
import { ApiError, createDevice, getMe, renameDevice as renameDeviceRequest } from "@/services/api";
import { clearLastTableId } from "@/services/prefs";

export type IdentityStatus = "unknown" | "anonymous" | "ready";

export interface IdentityState {
	status: IdentityStatus;
	deviceId: string | null;
	displayName: string | null;
	loading: boolean;
	/** true once loadIdentity finished (even without an answer from the server). */
	checked: boolean;
}

const initialState: IdentityState = {
	status: "unknown",
	deviceId: null,
	displayName: null,
	loading: false,
	checked: false,
};

/** Reads the stored token and asks the server who this device is. */
async function identify(): Promise<DeviceIdentity | null> {
	const token = await platform.tokenStore.get();
	if (!token) return null;
	try {
		return await getMe();
	} catch (error) {
		if (error instanceof ApiError && error.code === "unauthorized") {
			// WR-52: clear only the token that got the 401, never one stored after it.
			if ((await platform.tokenStore.get()) === token) await platform.tokenStore.clear();
			return null;
		}
		throw error;
	}
}

/**
 * token → GET /api/devices/me; 401 clears the token (anonymous). null = anonymous.
 * WR-53: runs again (on the next screen that asks) while the identity is still unknown, so a
 * check that got no answer at startup does not hide the known name for the whole session.
 */
export const loadIdentity = createAsyncThunk("identity/load", identify, {
	condition: (_arg, { getState }) => {
		const { identity } = getState() as { identity: IdentityState };
		return !identity.loading && identity.status === "unknown";
	},
});

/**
 * Lazy registration (UI-SPEC): the device is created on the first form that needs it.
 * Never creates a second device when a valid token is already stored.
 */
export const ensureDevice = createAsyncThunk(
	"identity/ensure",
	async (displayName: string, { getState }): Promise<DeviceIdentity> => {
		const { identity } = getState() as { identity: IdentityState };
		if (identity.status === "ready" && identity.deviceId && identity.displayName) {
			return { deviceId: identity.deviceId, displayName: identity.displayName };
		}
		const existing = await identify();
		if (existing) {
			// WR-53: the form asked for a name (the identity was unknown), so the name typed there
			// wins over the stored one instead of being silently dropped.
			const typed = normalizeName(displayName);
			if (typed.length === 0 || typed === existing.displayName) return existing;
			return renameDeviceRequest(typed);
		}
		const created = await createDevice(displayName);
		return { deviceId: created.deviceId, displayName: created.displayName };
	},
);

/**
 * ACCS-05: the device that is getting a seat back. S2 asks no name for it, so one that has none yet
 * is created with the seat's, and one the server knows keeps its own: nobody typed anything.
 */
export const ensureDeviceForSeat = createAsyncThunk(
	"identity/ensureForSeat",
	async (seatName: string, { getState }): Promise<DeviceIdentity> => {
		const { identity } = getState() as { identity: IdentityState };
		if (identity.status === "ready" && identity.deviceId && identity.displayName) {
			return { deviceId: identity.deviceId, displayName: identity.displayName };
		}
		const existing = await identify();
		if (existing) return existing;
		const created = await createDevice(seatName);
		return { deviceId: created.deviceId, displayName: created.displayName };
	},
);

/** D-04 (D2, "Trocar nome"): renames this device everywhere; the server answers the new name. */
export const renameDevice = createAsyncThunk("identity/rename", (displayName: string) =>
	renameDeviceRequest(displayName),
);

/**
 * ACCS-04: the server no longer recognizes this device. Forgets the token and the last table
 * so the start never retries them, and the identity becomes anonymous (S1).
 */
export const forgetDevice = createAsyncThunk(
	"identity/forget",
	async (_arg: void, { dispatch }) => {
		// Anonymous first (synchronously): S1 must not ask the server again with the old token.
		dispatch(identitySlice.actions.deviceForgotten());
		clearLastTableId();
		await platform.tokenStore.clear();
	},
);

function setIdentity(state: IdentityState, identity: DeviceIdentity | null) {
	state.loading = false;
	state.checked = true;
	state.status = identity ? "ready" : "anonymous";
	state.deviceId = identity?.deviceId ?? null;
	state.displayName = identity?.displayName ?? null;
}

const identitySlice = createSlice({
	name: "identity",
	initialState,
	reducers: {
		deviceForgotten: (state) => setIdentity(state, null),
	},
	extraReducers: (builder) => {
		builder
			.addCase(loadIdentity.pending, (state) => {
				state.loading = true;
			})
			.addCase(loadIdentity.fulfilled, (state, action) => {
				// Something else settled the identity while this check was in flight (forgotten by
				// a 401, or a device created by a form): keep that answer.
				if (state.status !== "unknown") {
					state.loading = false;
					state.checked = true;
					return;
				}
				setIdentity(state, action.payload);
			})
			.addCase(loadIdentity.rejected, (state) => {
				// No answer from the server: identity stays unknown (ensureDevice asks again).
				state.loading = false;
				state.checked = true;
			})
			.addCase(ensureDevice.fulfilled, (state, action) => setIdentity(state, action.payload))
			.addCase(ensureDeviceForSeat.fulfilled, (state, action) => setIdentity(state, action.payload))
			.addCase(renameDevice.fulfilled, (state, action) => {
				state.displayName = action.payload.displayName;
			});
	},
});

export const identityReducer = identitySlice.reducer;
