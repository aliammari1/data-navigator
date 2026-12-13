//! Custody of the host signing secret and LAN CA private key through an injected secure store.
//! The desktop supplies a password-encrypted local vault. Locked stores fail closed; plaintext
//! legacy files are adopted only after the destination store verifies their persistence.

use crate::auth_crypto::{KeyStore, shred};
use std::path::Path;

/// Stable name of the host secret entry in the local vault.
pub const HOST_SECRET_ENTRY: &str = "host-secret";
pub const CA_KEY_ENTRY: &str = "collab-ca-key-v1";
const MIN_SECRET_LEN: usize = 32;

/// Imports a plaintext file written by an earlier build into the injected store (verified by
/// readback) and removes the file. A file whose content differs from the stored value is left alone.
fn adopt_legacy_file(
    store: &dyn KeyStore,
    legacy: &Path,
    held: Option<String>,
) -> Result<Option<String>, String> {
    let Ok(raw) = std::fs::read_to_string(legacy) else {
        return Ok(held);
    };
    let legacy_value = raw.trim().to_string();
    match held {
        Some(value) => {
            if value == legacy_value {
                shred(legacy);
            }
            Ok(Some(value))
        }
        None if legacy_value.is_empty() => Ok(None),
        None => {
            store.set(&legacy_value)?;
            shred(legacy);
            Ok(Some(legacy_value))
        }
    }
}

/// The host signing secret (also the DuckDB Parquet key input). Generated into the local vault on
/// first run. Vault locked or entry malformed: error, never a file and never a new value.
pub fn resolve_host_secret(
    data_dir: &Path,
    datasets_dir: &Path,
    store: &dyn KeyStore,
) -> Result<String, String> {
    let held = store.get().map_err(|why| {
        format!("The host secret is locked: {why}. Unlock secure storage; nothing was changed.")
    })?;
    if let Some(value) = &held {
        if value.len() < MIN_SECRET_LEN {
            return Err("The stored host secret is malformed; refusing to replace it.".into());
        }
    }
    let legacy = data_dir.join(".host-secret");
    if let Some(value) = adopt_legacy_file(store, &legacy, held)? {
        if value.len() < MIN_SECRET_LEN {
            return Err("The legacy host secret file is malformed; it was left untouched.".into());
        }
        return Ok(value);
    }
    if legacy.exists() {
        return Err("The legacy host secret file is empty; it was left untouched.".into());
    }
    // A missing secret is never replaced while data encrypted under it exists: a new value would make
    // every existing dataset unreadable. Recovery is restoring the original vault entry.
    let has_datasets =
        std::fs::read_dir(datasets_dir).is_ok_and(|mut entries| entries.next().is_some());
    if has_datasets {
        return Err(
            "The host secret is missing from secure storage but encrypted datasets exist; refusing to create a new secret. Restore the original secret; nothing was changed."
                .into(),
        );
    }
    let generated = crate::file_mode::random_hex(32);
    store.set(&generated)?;
    Ok(generated)
}

/// The generated LAN CA private key (PEM): `Ok(None)` when none exists yet. A key file from an
/// earlier build is imported into the local vault and removed; with the vault locked the file is
/// not read and the error stops TLS provisioning.
pub fn load_ca_key(store: &dyn KeyStore, legacy_file: &Path) -> Result<Option<String>, String> {
    let held = store.get().map_err(|why| {
        format!("The LAN CA key is locked: {why}. Unlock secure storage; nothing was changed.")
    })?;
    adopt_legacy_file(store, legacy_file, held)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::auth_crypto::MemoryKeyStore;
    use std::sync::atomic::Ordering;

    fn dir() -> std::path::PathBuf {
        let d = std::env::temp_dir().join(format!("dn-custody-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn a_new_host_secret_goes_to_the_local_vault_and_never_to_a_file() {
        let d = dir();
        let keys = MemoryKeyStore::new();
        let first = resolve_host_secret(&d, &d.join("datasets"), &keys).unwrap();
        let again = resolve_host_secret(&d, &d.join("datasets"), &keys).unwrap();
        assert_eq!(
            (
                first == again,
                keys.get().unwrap() == Some(first),
                d.join(".host-secret").exists()
            ),
            (true, true, false)
        );
        let _ = std::fs::remove_dir_all(d);
    }

    #[test]
    fn a_locked_vault_fails_closed_and_the_legacy_file_is_untouched() {
        let d = dir();
        let legacy = "f".repeat(64);
        std::fs::write(d.join(".host-secret"), &legacy).unwrap();
        let keys = MemoryKeyStore::new();
        keys.unavailable.store(true, Ordering::SeqCst);
        let outcome = resolve_host_secret(&d, &d.join("datasets"), &keys);
        assert_eq!(
            (
                outcome.is_err(),
                std::fs::read_to_string(d.join(".host-secret")).unwrap()
            ),
            (true, legacy)
        );
        let _ = std::fs::remove_dir_all(d);
    }

    #[test]
    fn a_legacy_host_secret_file_is_imported_once_so_existing_data_keeps_opening() {
        let d = dir();
        let legacy = "ab".repeat(32);
        std::fs::write(d.join(".host-secret"), &legacy).unwrap();
        let keys = MemoryKeyStore::new();
        let got = resolve_host_secret(&d, &d.join("datasets"), &keys).unwrap();
        assert_eq!(
            (got, keys.get().unwrap(), d.join(".host-secret").exists()),
            (legacy.clone(), Some(legacy), false)
        );
        let _ = std::fs::remove_dir_all(d);
    }

    #[test]
    fn a_differing_legacy_file_never_replaces_the_stored_value_and_is_kept() {
        let d = dir();
        let keys = MemoryKeyStore::new();
        keys.set(&"c".repeat(64)).unwrap();
        std::fs::write(d.join(".host-secret"), "d".repeat(64)).unwrap();
        let got = resolve_host_secret(&d, &d.join("datasets"), &keys).unwrap();
        assert_eq!(
            (got, d.join(".host-secret").exists()),
            ("c".repeat(64), true)
        );
        let _ = std::fs::remove_dir_all(d);
    }

    #[test]
    fn a_malformed_stored_secret_is_refused_not_replaced() {
        let d = dir();
        let keys = MemoryKeyStore::new();
        keys.set("short").unwrap();
        assert_eq!(
            (
                resolve_host_secret(&d, &d.join("datasets"), &keys).is_err(),
                keys.get().unwrap()
            ),
            (true, Some("short".to_string()))
        );
        let _ = std::fs::remove_dir_all(d);
    }

    #[test]
    fn the_ca_key_file_is_imported_into_the_vault_and_removed_but_never_read_when_locked() {
        let d = dir();
        let file = d.join("rootCA-key.pem");
        std::fs::write(&file, "PEM-BODY").unwrap();
        let offline = MemoryKeyStore::new();
        offline.unavailable.store(true, Ordering::SeqCst);
        let refused = load_ca_key(&offline, &file);
        let kept = file.exists();
        let keys = MemoryKeyStore::new();
        let imported = load_ca_key(&keys, &file).unwrap();
        assert_eq!(
            (refused.is_err(), kept, imported, file.exists()),
            (true, true, Some("PEM-BODY".to_string()), false)
        );
        let _ = std::fs::remove_dir_all(d);
    }

    #[test]
    fn a_missing_host_secret_is_never_regenerated_while_datasets_exist() {
        let d = dir();
        std::fs::create_dir_all(d.join("datasets")).unwrap();
        std::fs::write(d.join("datasets").join("sales.parquet"), b"encrypted").unwrap();
        let keys = MemoryKeyStore::new();
        assert_eq!(
            (
                resolve_host_secret(&d, &d.join("datasets"), &keys).is_err(),
                keys.get().unwrap()
            ),
            (true, None)
        );
        let _ = std::fs::remove_dir_all(d);
    }
}
