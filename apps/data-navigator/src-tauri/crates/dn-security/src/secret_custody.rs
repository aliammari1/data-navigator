//! Custody of the two long-lived secrets that are not databases: the host signing secret and the
//! LAN CA private key. Both live only in the OS keyring (Secret Service, Keychain, Credential
//! Manager). Owner-only file modes are access control, not encryption, so there is no file
//! fallback: with no keyring the dependent feature fails closed and existing files are left
//! untouched. Plaintext files written by earlier builds are imported into the keyring, verified by
//! reading the value back, and only then overwritten and removed.

use crate::auth_crypto::{FailureLatch, KeyStore, real_keyring_allowed, shred};
use std::path::Path;
use std::sync::Mutex;

const SERVICE: &str = "com.datanavigator.desktop";
/// Existing keyring entry name, kept so installs that already hold the secret keep working.
pub const HOST_SECRET_ENTRY: &str = "host-secret";
pub const CA_KEY_ENTRY: &str = "collab-ca-key-v1";
const MIN_SECRET_LEN: usize = 32;

/// OS keyring entry holding an arbitrary string secret.
pub struct OsSecretStore {
    user: &'static str,
    cached: Mutex<Option<String>>,
    cooldown: FailureLatch,
}

impl OsSecretStore {
    pub fn new(user: &'static str) -> Self {
        Self {
            user,
            cached: Mutex::new(None),
            cooldown: FailureLatch::new(),
        }
    }

    fn entry(&self) -> Result<keyring::Entry, String> {
        if !real_keyring_allowed() {
            return Err("OS keyring unavailable: disabled in unit tests".into());
        }
        keyring::Entry::new(SERVICE, self.user).map_err(|e| format!("OS keyring unavailable: {e}"))
    }
}

impl KeyStore for OsSecretStore {
    fn get(&self) -> Result<Option<String>, String> {
        if let Some(value) = self.cached.lock().unwrap().clone() {
            return Ok(Some(value));
        }
        self.cooldown.run(|| self.read())
    }

    fn set(&self, value: &str) -> Result<(), String> {
        self.cooldown.run(|| self.write(value))
    }

    fn retry(&self) {
        self.cooldown.reset();
    }
}

impl OsSecretStore {
    fn read(&self) -> Result<Option<String>, String> {
        match self.entry()?.get_password() {
            Ok(value) => {
                *self.cached.lock().unwrap() = Some(value.clone());
                Ok(Some(value))
            }
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(e) => Err(format!("OS keyring unavailable: {e}")),
        }
    }

    fn write(&self, value: &str) -> Result<(), String> {
        let entry = self.entry()?;
        entry
            .set_password(value)
            .map_err(|e| format!("OS keyring unavailable: {e}"))?;
        match entry.get_password() {
            Ok(read) if read == value => {
                *self.cached.lock().unwrap() = Some(value.to_string());
                Ok(())
            }
            _ => Err(format!(
                "OS keyring did not retain the {} secret.",
                self.user
            )),
        }
    }
}

/// Imports a plaintext file written by an earlier build into the keyring (verified by readback)
/// and removes the file. A file whose content differs from the keyring value is left alone.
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

/// The host signing secret (also the DuckDB Parquet key input). Generated into the keyring on
/// first run. Keyring unavailable or entry malformed: error, never a file and never a new value.
pub fn resolve_host_secret(
    data_dir: &Path,
    datasets_dir: &Path,
    store: &dyn KeyStore,
) -> Result<String, String> {
    let held = store.get().map_err(|why| {
        format!(
            "The host secret is locked: {why}. Unlock or start the OS keyring; nothing was changed."
        )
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
    // every existing dataset unreadable. Recovery is restoring the keyring entry.
    let has_datasets =
        std::fs::read_dir(datasets_dir).is_ok_and(|mut entries| entries.next().is_some());
    if has_datasets {
        return Err(
            "The host secret is missing from the OS keyring but encrypted datasets exist; refusing to create a new secret. Restore the keyring entry; nothing was changed."
                .into(),
        );
    }
    let generated = crate::file_mode::random_hex(32);
    store.set(&generated)?;
    Ok(generated)
}

/// The generated LAN CA private key (PEM): `Ok(None)` when none exists yet. A key file from an
/// earlier build is imported into the keyring and removed; with the keyring unavailable the file
/// is not read and the error stops TLS provisioning.
pub fn load_ca_key(store: &dyn KeyStore, legacy_file: &Path) -> Result<Option<String>, String> {
    let held = store.get().map_err(|why| {
        format!(
            "The LAN CA key is locked: {why}. Unlock or start the OS keyring; nothing was changed."
        )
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
    fn a_new_host_secret_goes_to_the_keyring_and_never_to_a_file() {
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
    fn without_a_keyring_the_host_secret_fails_closed_and_the_legacy_file_is_untouched() {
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
    fn a_differing_legacy_file_never_replaces_the_keyring_value_and_is_kept() {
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
    fn the_ca_key_file_is_imported_into_the_keyring_and_removed_but_never_read_without_one() {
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

    /// Needs a Secret Service, so it only runs through `tests/native/private-keyring.sh`, which
    /// provides a throwaway daemon in a private runtime directory and drives the phases below as
    /// separate processes with a test-only entry name (never a production entry).
    #[test]
    #[ignore = "touches the real OS keyring; run through the private-keyring harness"]
    fn real_keyring_custody_phase() {
        assert!(
            real_keyring_allowed(),
            "run through tests/native/private-keyring.sh, never against a desktop keyring"
        );
        let var = |name: &str| std::env::var(name).unwrap_or_else(|_| panic!("{name} not set"));
        let user = var("DN_KEYRING_TEST_USER");
        assert!(user.starts_with("dn-test-"), "test entries only");
        let user: &'static str = Box::leak(user.into_boxed_str());
        let record = std::path::PathBuf::from(var("DN_KEYRING_RECORD"));
        let d = dir();
        let store = OsSecretStore::new(user);
        match var("DN_KEYRING_PHASE").as_str() {
            "write" => {
                let secret = resolve_host_secret(&d, &d.join("datasets"), &store).unwrap();
                std::fs::write(&record, secret).unwrap();
            }
            "read" => {
                let secret = resolve_host_secret(&d, &d.join("datasets"), &store).unwrap();
                assert_eq!(secret, std::fs::read_to_string(&record).unwrap());
            }
            "absent" => {
                let started = std::time::Instant::now();
                let outcome = resolve_host_secret(&d, &d.join("datasets"), &store);
                assert!(outcome.is_err() && started.elapsed().as_secs() < 10);
                assert!(!d.join(".host-secret").exists());
            }
            "cleanup" => {
                keyring::Entry::new(SERVICE, user)
                    .unwrap()
                    .delete_credential()
                    .unwrap();
            }
            other => panic!("unknown phase {other}"),
        }
        assert!(!d.join(".host-secret").exists());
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
