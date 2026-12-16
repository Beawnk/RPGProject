//! Native side of "Mesa de RPG": the only IPC surface is three commands that keep the device
//! token in the OS credential store (Windows Credential Manager), ACCS-04.

use keyring::v1::{Entry, Error};

/// Credential Manager service name = bundle identifier (D-26). Changing it orphans stored tokens.
const SERVICE: &str = "dev.bea.rpgproject";

/// Reads the token for `account` (`device-token@<server host>`); a missing entry is `None`.
#[tauri::command]
fn token_get(account: String) -> Result<Option<String>, String> {
    let entry = Entry::new(SERVICE, &account).map_err(|e| e.to_string())?;
    match entry.get_password() {
        Ok(token) => Ok(Some(token)),
        Err(Error::NoEntry) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

/// Stores (or replaces) the token for `account`.
#[tauri::command]
fn token_set(account: String, token: String) -> Result<(), String> {
    Entry::new(SERVICE, &account)
        .and_then(|entry| entry.set_password(&token))
        .map_err(|e| e.to_string())
}

/// Deletes the token for `account`; deleting a missing entry counts as success.
#[tauri::command]
fn token_clear(account: String) -> Result<(), String> {
    match Entry::new(SERVICE, &account).and_then(|entry| entry.delete_credential()) {
        Ok(()) | Err(Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![token_get, token_set, token_clear])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
