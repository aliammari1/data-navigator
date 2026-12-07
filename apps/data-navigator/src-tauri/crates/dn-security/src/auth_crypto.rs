//! At-rest encryption of `auth.db` (SQLCipher, enabled by default, never opt-in).
//!
//! Invariants:
//! - The database key is 32 random bytes held only by the OS keyring under its own entry. There is
//!   no key file and no fallback: when the keyring is unavailable the store is locked, not opened.
//! - A missing key never causes a new key to be generated for an existing encrypted database, and
//!   an unreadable database (wrong key, unsupported format, foreign file) is never written to,
//!   replaced or deleted.
//! - A plaintext `auth.db` is migrated once: checkpoint, private backup, `sqlcipher_export` into a
//!   temporary file, verification (keyed open, header, per-table row counts), atomic rename. Any
//!   failure keeps the original; a failure after the swap restores it. The plaintext backup is
//!   overwritten and removed only after the encrypted file has been verified in place.
//! - Keys are never logged or returned in error messages.

use rusqlite::Connection;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

const KEYRING_SERVICE: &str = "com.datanavigator.desktop";
const KEYRING_USER: &str = "auth-db-key-v1";
const PLAIN_HEADER: &[u8; 16] = b"SQLite format 3\0";

/// Custody of the database key. The production implementation is the OS keyring.
pub trait KeyStore: Send + Sync {
    /// `Ok(None)` when no key has been stored; `Err` when the store itself is unavailable.
    fn get(&self) -> Result<Option<String>, String>;
    fn set(&self, key_hex: &str) -> Result<(), String>;
    /// Forget a remembered failure so the next access asks the keyring again (explicit user retry).
    fn retry(&self) {}
}

/// Remembers a failed keyring access until the user explicitly retries, so a locked or absent
/// keyring is asked once, never on every poll or on a timer (each Secret Service call can raise an
/// unlock prompt). The store stays locked meanwhile (no fallback); `reset` is the retry.
pub struct FailureLatch {
    failed: Mutex<Option<String>>,
}

impl FailureLatch {
    pub fn new() -> Self {
        Self {
            failed: Mutex::new(None),
        }
    }

    /// Runs `access` unless an earlier access failed, in which case that error is returned
    /// without touching the keyring.
    pub fn run<T>(&self, access: impl FnOnce() -> Result<T, String>) -> Result<T, String> {
        if let Some(why) = self.failed.lock().unwrap().as_ref() {
            return Err(why.clone());
        }
        let outcome = access();
        *self.failed.lock().unwrap() = outcome.as_ref().err().cloned();
        outcome
    }

    pub fn reset(&self) {
        *self.failed.lock().unwrap() = None;
    }
}

impl Default for FailureLatch {
    fn default() -> Self {
        Self::new()
    }
}

/// Unit tests must never reach a real keyring (it can raise unlock prompts on a developer
/// desktop). The real-keyring tests set this variable from a script that isolates the runtime dir.
pub fn real_keyring_allowed() -> bool {
    !cfg!(test) || std::env::var("DN_TEST_PRIVATE_KEYRING").is_ok_and(|v| v == "1")
}

/// OS keyring (Secret Service, Keychain, Credential Manager) under a dedicated entry.
pub struct OsKeyStore {
    cached: Mutex<Option<String>>,
    cooldown: FailureLatch,
}

impl OsKeyStore {
    pub fn new() -> Self {
        Self {
            cached: Mutex::new(None),
            cooldown: FailureLatch::new(),
        }
    }

    fn entry() -> Result<keyring::Entry, String> {
        if !real_keyring_allowed() {
            return Err("OS keyring unavailable: disabled in unit tests".into());
        }
        keyring::Entry::new(KEYRING_SERVICE, KEYRING_USER)
            .map_err(|e| format!("OS keyring unavailable: {e}"))
    }
}

impl Default for OsKeyStore {
    fn default() -> Self {
        Self::new()
    }
}

impl KeyStore for OsKeyStore {
    fn get(&self) -> Result<Option<String>, String> {
        if let Some(key) = self.cached.lock().unwrap().clone() {
            return Ok(Some(key));
        }
        self.cooldown.run(|| self.read())
    }

    fn set(&self, key_hex: &str) -> Result<(), String> {
        self.cooldown.run(|| self.write(key_hex))
    }

    fn retry(&self) {
        self.cooldown.reset();
    }
}

impl OsKeyStore {
    fn read(&self) -> Result<Option<String>, String> {
        match Self::entry()?.get_password() {
            Ok(key) if is_key_hex(&key) => {
                *self.cached.lock().unwrap() = Some(key.clone());
                Ok(Some(key))
            }
            Ok(_) => {
                Err("The stored auth database key is malformed; refusing to replace it.".into())
            }
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(e) => Err(format!("OS keyring unavailable: {e}")),
        }
    }

    fn write(&self, key_hex: &str) -> Result<(), String> {
        let entry = Self::entry()?;
        entry
            .set_password(key_hex)
            .map_err(|e| format!("OS keyring unavailable: {e}"))?;
        // Read back: a keyring that accepts a write but cannot return it must not hold the only key.
        match entry.get_password() {
            Ok(read) if read == key_hex => {
                *self.cached.lock().unwrap() = Some(key_hex.to_string());
                Ok(())
            }
            _ => Err("OS keyring did not retain the auth database key.".into()),
        }
    }
}

pub fn is_key_hex(value: &str) -> bool {
    value.len() == 64 && value.bytes().all(|b| b.is_ascii_hexdigit())
}

fn generate_key() -> String {
    use rand::RngCore;
    let mut bytes = [0u8; 32];
    rand::rngs::OsRng.fill_bytes(&mut bytes);
    hex::encode(bytes)
}

/// Why the store could not be opened. Every variant leaves the files untouched.
#[derive(Debug, PartialEq, Eq)]
pub enum Locked {
    /// The OS keyring cannot be reached.
    KeyringUnavailable(String),
    /// The database is encrypted and no key is held (lost keyring entry, other machine, or the
    /// previous desktop app's key): recover with an exported key.
    KeyMissing,
    /// A key is held but does not open the file (wrong key or a format this build cannot read).
    KeyRejected,
}

impl std::fmt::Display for Locked {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Locked::KeyringUnavailable(why) => write!(
                f,
                "auth.db is locked: {why}. Unlock or start the OS keyring (Secret Service, Keychain or Credential Manager); the database was not modified."
            ),
            Locked::KeyMissing => write!(
                f,
                "auth.db is encrypted and its key is not available on this device. Recover with the exported key (auth recovery); the database was not modified."
            ),
            Locked::KeyRejected => write!(
                f,
                "auth.db is encrypted and the stored key does not open it (wrong key, or a format this app cannot read). The database was not modified; recover with the correct exported key."
            ),
        }
    }
}

#[derive(Debug, PartialEq, Eq)]
enum Disk {
    Missing,
    Plaintext,
    Encrypted,
}

fn probe(path: &Path) -> Result<Disk, String> {
    use std::io::Read;
    let mut file = match std::fs::File::open(path) {
        Ok(f) => f,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Disk::Missing),
        Err(e) => return Err(format!("Cannot read auth.db: {e}")),
    };
    let mut header = [0u8; 16];
    let read = file
        .read(&mut header)
        .map_err(|e| format!("Cannot read auth.db: {e}"))?;
    Ok(match read {
        0 => Disk::Missing,
        16 if &header == PLAIN_HEADER => Disk::Plaintext,
        _ => Disk::Encrypted,
    })
}

fn sibling(path: &Path, suffix: &str) -> PathBuf {
    let mut name = path.file_name().unwrap_or_default().to_os_string();
    name.push(suffix);
    path.with_file_name(name)
}

fn quote(path: &Path) -> String {
    path.to_string_lossy().replace('\'', "''")
}

/// Opens `path` with `key_hex` and proves the key is right (a wrong key fails on first read).
fn open_keyed(path: &Path, key_hex: &str) -> Result<Connection, rusqlite::Error> {
    let conn = Connection::open(path)?;
    conn.execute_batch(&format!("PRAGMA key = \"x'{key_hex}'\";"))?;
    conn.query_row("SELECT count(*) FROM sqlite_master", [], |row| {
        row.get::<_, i64>(0)
    })?;
    Ok(conn)
}

fn table_counts(conn: &Connection) -> Result<Vec<(String, i64)>, rusqlite::Error> {
    let mut names = conn.prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    )?;
    let names: Vec<String> = names
        .query_map([], |row| row.get(0))?
        .collect::<Result<_, _>>()?;
    names
        .into_iter()
        .map(|name| {
            let count = conn.query_row(&format!("SELECT count(*) FROM \"{name}\""), [], |row| {
                row.get(0)
            })?;
            Ok((name, count))
        })
        .collect()
}

/// Overwrites then removes a file that held plaintext.
pub(crate) fn shred(path: &Path) {
    if let Ok(meta) = std::fs::metadata(path) {
        if let Ok(mut file) = std::fs::OpenOptions::new().write(true).open(path) {
            use std::io::Write;
            let zeros = [0u8; 8192];
            let mut left = meta.len();
            while left > 0 {
                let n = left.min(zeros.len() as u64) as usize;
                if file.write_all(&zeros[..n]).is_err() {
                    break;
                }
                left -= n as u64;
            }
            let _ = file.sync_all();
        }
    }
    let _ = std::fs::remove_file(path);
}

fn remove_journal_files(path: &Path) {
    for suffix in ["-wal", "-shm", "-journal"] {
        let _ = std::fs::remove_file(sibling(path, suffix));
    }
}

/// Test-only failure injection points for the migration.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Fault {
    None,
    AfterBackup,
    AfterExport,
    AfterSwap,
}

/// Migrates a plaintext SQLite file to SQLCipher in place, recoverably. See the module docs.
pub fn migrate_plaintext(path: &Path, key_hex: &str, fault: Fault) -> Result<(), String> {
    let backup = sibling(path, ".plaintext.bak");
    let temp = sibling(path, ".encrypting.tmp");
    let _ = std::fs::remove_file(&temp); // stale from an interrupted attempt; never the original

    let expected = {
        let source =
            Connection::open(path).map_err(|e| format!("Cannot open plaintext auth.db: {e}"))?;
        source
            .query_row("PRAGMA wal_checkpoint(TRUNCATE)", [], |row| {
                row.get::<_, i64>(0)
            })
            .map_err(|e| format!("Cannot checkpoint auth.db: {e}"))?;
        source
            .query_row("PRAGMA journal_mode = DELETE", [], |row| {
                row.get::<_, String>(0)
            })
            .map_err(|e| format!("Cannot prepare auth.db for migration: {e}"))?;
        table_counts(&source).map_err(|e| format!("Cannot read auth.db: {e}"))?
    };

    crate::file_mode::create_owner_only_file(&backup)?;
    std::fs::copy(path, &backup).map_err(|e| format!("Cannot back up auth.db: {e}"))?;
    if fault == Fault::AfterBackup {
        let _ = std::fs::remove_file(&temp);
        return Err("injected fault after backup".into());
    }

    let export = (|| -> Result<(), String> {
        let source = Connection::open(path).map_err(|e| e.to_string())?;
        crate::file_mode::create_owner_only_file(&temp)?;
        source
            .execute_batch(&format!(
                "ATTACH DATABASE '{}' AS encrypted KEY \"x'{key_hex}'\"; \
                 SELECT sqlcipher_export('encrypted'); DETACH DATABASE encrypted;",
                quote(&temp)
            ))
            .map_err(|e| format!("Cannot export auth.db: {e}"))?;
        drop(source);
        if fault == Fault::AfterExport {
            return Err("injected fault after export".into());
        }
        let encrypted = open_keyed(&temp, key_hex)
            .map_err(|e| format!("Encrypted copy failed verification: {e}"))?;
        let actual = table_counts(&encrypted).map_err(|e| e.to_string())?;
        if actual != expected {
            return Err("Encrypted copy does not match the original (row counts differ).".into());
        }
        drop(encrypted);
        if probe(&temp)? != Disk::Encrypted {
            return Err("Encrypted copy still has a plaintext header.".into());
        }
        std::fs::File::open(&temp)
            .and_then(|f| f.sync_all())
            .map_err(|e| e.to_string())
    })();
    if let Err(e) = export {
        let _ = std::fs::remove_file(&temp); // original and backup are untouched
        return Err(e);
    }

    // Atomic swap, then verify the file actually in place; restore the original on any failure.
    std::fs::rename(&temp, path).map_err(|e| {
        let _ = std::fs::remove_file(&temp);
        format!("Cannot install encrypted auth.db: {e}")
    })?;
    remove_journal_files(path);
    let verified = (|| -> Result<(), String> {
        if fault == Fault::AfterSwap {
            return Err("injected fault after swap".into());
        }
        let conn = open_keyed(path, key_hex).map_err(|e| e.to_string())?;
        (table_counts(&conn).map_err(|e| e.to_string())? == expected)
            .then_some(())
            .ok_or_else(|| "row counts differ after swap".to_string())
    })();
    if let Err(e) = verified {
        let failed = sibling(path, ".encrypted-failed");
        let _ = std::fs::rename(path, &failed);
        std::fs::copy(&backup, path).map_err(|c| {
            format!("Migration failed ({e}) and the original could not be restored automatically ({c}); restore {}", backup.display())
        })?;
        return Err(format!("Migration rolled back: {e}"));
    }
    shred(&backup);
    Ok(())
}

/// Resolves the key for `path` and opens it, migrating or creating as the on-disk state requires.
pub fn open_encrypted(path: &Path, keys: &dyn KeyStore) -> Result<Connection, String> {
    let locked = |l: Locked| l.to_string();
    let stored = keys
        .get()
        .map_err(|e| locked(Locked::KeyringUnavailable(e)))?;
    match probe(path)? {
        Disk::Encrypted => {
            let Some(key) = stored else {
                return Err(locked(Locked::KeyMissing));
            };
            // A leftover backup means an earlier migration was interrupted after the swap.
            let conn = open_keyed(path, &key).map_err(|_| locked(Locked::KeyRejected))?;
            shred(&sibling(path, ".plaintext.bak"));
            Ok(conn)
        }
        state @ (Disk::Missing | Disk::Plaintext) => {
            let key = if let Some(key) = stored {
                key
            } else {
                let key = generate_key();
                keys.set(&key)
                    .map_err(|e| locked(Locked::KeyringUnavailable(e)))?;
                key
            };
            if state == Disk::Plaintext {
                migrate_plaintext(path, &key, Fault::None)?;
            }
            open_keyed(path, &key).map_err(|e| format!("Failed to open auth.db: {e}"))
        }
    }
}

/// Explicit recovery: stores `key_hex` as the database key only if it actually opens `path`.
pub fn recover_with_key(path: &Path, keys: &dyn KeyStore, key_hex: &str) -> Result<(), String> {
    if !is_key_hex(key_hex) {
        return Err("The recovery key must be 64 hexadecimal characters.".into());
    }
    if probe(path)? != Disk::Encrypted {
        return Err("auth.db is not an encrypted database; nothing to recover.".into());
    }
    open_keyed(path, &key_hex.to_ascii_lowercase()).map_err(|_| Locked::KeyRejected.to_string())?;
    keys.set(&key_hex.to_ascii_lowercase())
}

#[cfg(any(test, feature = "test-support"))]
pub struct MemoryKeyStore {
    key: Mutex<Option<String>>,
    pub unavailable: std::sync::atomic::AtomicBool,
}

#[cfg(any(test, feature = "test-support"))]
impl MemoryKeyStore {
    pub fn new() -> Self {
        Self {
            key: Mutex::new(None),
            unavailable: false.into(),
        }
    }
}

#[cfg(any(test, feature = "test-support"))]
impl Default for MemoryKeyStore {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(any(test, feature = "test-support"))]
impl KeyStore for MemoryKeyStore {
    fn get(&self) -> Result<Option<String>, String> {
        if self.unavailable.load(std::sync::atomic::Ordering::SeqCst) {
            return Err("no secret service".into());
        }
        Ok(self.key.lock().unwrap().clone())
    }
    fn set(&self, key_hex: &str) -> Result<(), String> {
        if self.unavailable.load(std::sync::atomic::Ordering::SeqCst) {
            return Err("no secret service".into());
        }
        *self.key.lock().unwrap() = Some(key_hex.to_string());
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn dir() -> PathBuf {
        let d = std::env::temp_dir().join(format!("dn-authcrypto-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    fn plaintext_db(path: &Path) {
        let conn = Connection::open(path).unwrap();
        conn.execute_batch(
            "PRAGMA journal_mode = WAL; CREATE TABLE user (id TEXT, email TEXT); \
             INSERT INTO user VALUES ('1','owner@example.test'),('2','second@example.test'); \
             CREATE TABLE session (token TEXT); INSERT INTO session VALUES ('synthetic-token');",
        )
        .unwrap();
    }

    fn contains(path: &Path, needle: &[u8]) -> bool {
        std::fs::read(path).is_ok_and(|b| b.windows(needle.len()).any(|w| w == needle))
    }

    #[test]
    fn a_new_database_is_created_encrypted_with_a_keyring_key() {
        let d = dir();
        let path = d.join("auth.db");
        let keys = MemoryKeyStore::new();
        let conn = open_encrypted(&path, &keys).unwrap();
        conn.execute_batch("CREATE TABLE t (v TEXT); INSERT INTO t VALUES ('owner@example.test');")
            .unwrap();
        drop(conn);
        let key = keys.get().unwrap().unwrap();
        assert_eq!(
            (
                is_key_hex(&key),
                probe(&path).unwrap(),
                contains(&path, b"owner@example.test")
            ),
            (true, Disk::Encrypted, false)
        );
        assert!(open_encrypted(&path, &keys).is_ok());
        let _ = std::fs::remove_dir_all(d);
    }

    #[test]
    fn plaintext_migrates_atomically_keeps_data_and_removes_the_plaintext_backup() {
        let d = dir();
        let path = d.join("auth.db");
        plaintext_db(&path);
        let keys = MemoryKeyStore::new();
        let conn = open_encrypted(&path, &keys).unwrap();
        let counts = table_counts(&conn).unwrap();
        drop(conn);
        assert_eq!(counts, vec![("session".into(), 1), ("user".into(), 2)]);
        let leftovers: Vec<String> = std::fs::read_dir(&d)
            .unwrap()
            .map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
            .filter(|n| n != "auth.db" && !n.starts_with("auth.db-"))
            .collect();
        assert_eq!(
            (
                probe(&path).unwrap(),
                contains(&path, b"owner@example.test"),
                leftovers
            ),
            (Disk::Encrypted, false, Vec::<String>::new())
        );
        let _ = std::fs::remove_dir_all(d);
    }

    #[test]
    fn a_failed_keyring_access_is_not_repeated_until_an_explicit_retry() {
        let cooldown = FailureLatch::new();
        let calls = std::cell::Cell::new(0);
        let attempt = || {
            calls.set(calls.get() + 1);
            Err::<(), String>("OS keyring unavailable: locked".into())
        };
        let results = [
            cooldown.run(attempt),
            cooldown.run(attempt),
            cooldown.run(attempt),
        ];
        assert_eq!(
            (calls.get(), results.iter().all(std::result::Result::is_err)),
            (1, true)
        );
    }

    #[test]
    fn a_busy_wal_database_is_refused_unchanged_then_migrates_with_its_wal_rows() {
        let d = dir();
        let path = d.join("auth.db");
        plaintext_db(&path);
        // A live connection with auto-checkpoint off keeps the newest row only in auth.db-wal.
        let live = Connection::open(&path).unwrap();
        live.execute_batch(
            "PRAGMA wal_autocheckpoint = 0; INSERT INTO user VALUES ('3','wal-only@example.test');",
        )
        .unwrap();
        let keys = MemoryKeyStore::new();
        let refused = open_encrypted(&path, &keys).is_err();
        let still_plaintext = probe(&path).unwrap() == Disk::Plaintext;
        drop(live);
        let conn = open_encrypted(&path, &keys).unwrap();
        let counts = table_counts(&conn).unwrap();
        drop(conn);
        let plaintext_left = std::fs::read_dir(&d)
            .unwrap()
            .map(|e| e.unwrap().path())
            .filter(|p| contains(p, b"wal-only@example.test") || contains(p, b"owner@example.test"))
            .count();
        assert_eq!(
            (refused, still_plaintext, counts, plaintext_left),
            (
                true,
                true,
                vec![("session".into(), 1), ("user".into(), 3)],
                0
            )
        );
        let _ = std::fs::remove_dir_all(d);
    }

    #[test]
    fn failed_migration_at_any_stage_keeps_the_original_readable_and_recoverable() {
        for fault in [Fault::AfterBackup, Fault::AfterExport, Fault::AfterSwap] {
            let d = dir();
            let path = d.join("auth.db");
            plaintext_db(&path);
            let key = generate_key();
            let outcome = migrate_plaintext(&path, &key, fault);
            // Original data still opens as plaintext, regardless of where the failure hit.
            let reopened = Connection::open(&path).unwrap();
            let counts = table_counts(&reopened).unwrap();
            let still_plain = probe(&path).unwrap() == Disk::Plaintext;
            assert_eq!(
                (
                    outcome.is_err(),
                    counts,
                    still_plain,
                    sibling(&path, ".encrypting.tmp").exists()
                ),
                (
                    true,
                    vec![("session".into(), 1), ("user".into(), 2)],
                    true,
                    false
                ),
                "fault at a stage left the store unusable"
            );
            // The backup survives so the user can always restore it by hand.
            assert!(
                fault == Fault::AfterBackup
                    || fault == Fault::AfterExport
                    || sibling(&path, ".plaintext.bak").exists()
            );
            // A retry after the fault succeeds (idempotent).
            drop(reopened);
            assert!(migrate_plaintext(&path, &key, Fault::None).is_ok());
            assert!(open_keyed(&path, &key).is_ok());
            let _ = std::fs::remove_dir_all(d);
        }
    }

    #[test]
    fn unreadable_encrypted_stores_fail_closed_and_are_never_modified() {
        let d = dir();
        let path = d.join("auth.db");
        let key = generate_key();
        {
            let conn = Connection::open(&path).unwrap();
            conn.execute_batch(&format!(
                "PRAGMA key = \"x'{key}'\"; CREATE TABLE t (v TEXT); INSERT INTO t VALUES ('x');"
            ))
            .unwrap();
        }
        let before = std::fs::read(&path).unwrap();

        let missing_key = MemoryKeyStore::new();
        let wrong_key = MemoryKeyStore::new();
        wrong_key.set(&generate_key()).unwrap();
        let no_keyring = MemoryKeyStore::new();
        no_keyring
            .unavailable
            .store(true, std::sync::atomic::Ordering::SeqCst);

        let errors = [
            open_encrypted(&path, &missing_key).err().unwrap(),
            open_encrypted(&path, &wrong_key).err().unwrap(),
            open_encrypted(&path, &no_keyring).err().unwrap(),
        ];
        assert_eq!(
            (
                errors[0].contains("key is not available"),
                errors[1].contains("does not open it"),
                errors[2].contains("keyring"),
                missing_key.get().unwrap(),
                std::fs::read(&path).unwrap() == before,
            ),
            (true, true, true, None, true)
        );
        // A foreign (non-SQLCipher) file behaves the same way and is left alone.
        let foreign = d.join("foreign.db");
        std::fs::write(&foreign, vec![7u8; 4096]).unwrap();
        let keys = MemoryKeyStore::new();
        keys.set(&key).unwrap();
        assert!(open_encrypted(&foreign, &keys).is_err());
        assert_eq!(std::fs::read(&foreign).unwrap(), vec![7u8; 4096]);
        // Keyring down while the database is plaintext: nothing is created, nothing migrated.
        let plain = d.join("plain.db");
        plaintext_db(&plain);
        assert!(open_encrypted(&plain, &no_keyring).is_err());
        assert_eq!(probe(&plain).unwrap(), Disk::Plaintext);
        let _ = std::fs::remove_dir_all(d);
    }

    #[test]
    fn recovery_stores_only_a_key_that_really_opens_the_database() {
        let d = dir();
        let path = d.join("auth.db");
        let key = generate_key();
        {
            let conn = Connection::open(&path).unwrap();
            conn.execute_batch(&format!(
                "PRAGMA key = \"x'{key}'\"; CREATE TABLE t (v TEXT);"
            ))
            .unwrap();
        }
        let keys = MemoryKeyStore::new();
        let bad = recover_with_key(&path, &keys, &generate_key()).is_err();
        let malformed = recover_with_key(&path, &keys, "not-a-key").is_err();
        assert_eq!((bad, malformed, keys.get().unwrap()), (true, true, None));
        recover_with_key(&path, &keys, &key.to_uppercase()).unwrap();
        assert!(open_encrypted(&path, &keys).is_ok());
        let _ = std::fs::remove_dir_all(d);
    }
}
