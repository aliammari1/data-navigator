//! Password-encrypted custody for desktop secrets. SQLCipher owns the salted password KDF,
//! authenticated page encryption, and crash-safe rekey. This module never contacts an external secret store.
use crate::auth_crypto::KeyStore;
use rusqlite::{Connection, OpenFlags, OptionalExtension, params};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

const LOCKED: &str = "Local vault is locked. Sign in with your login password.";
const REJECTED: &str = "Incorrect password or unreadable local vault. No keys were replaced.";

/// One encrypted vault shared by the auth, dataset, and LAN certificate key stores.
pub struct PasswordVault {
    path: PathBuf,
    connection: Mutex<Option<Connection>>,
}

impl PasswordVault {
    pub fn new(path: PathBuf) -> Self {
        Self {
            path,
            connection: Mutex::new(None),
        }
    }

    pub fn exists(&self) -> bool {
        self.path.exists()
    }

    pub fn is_unlocked(&self) -> bool {
        self.connection.lock().is_ok_and(|conn| conn.is_some())
    }

    pub fn lock(&self) {
        if let Ok(mut conn) = self.connection.lock() {
            *conn = None;
        }
    }

    fn open(&self, password: &str) -> Result<Connection, String> {
        let conn = Connection::open_with_flags(&self.path, OpenFlags::SQLITE_OPEN_READ_WRITE)
            .map_err(|_| REJECTED.to_string())?;
        configure(&conn, password)?;
        let version: i64 = conn
            .pragma_query_value(None, "user_version", |r| r.get(0))
            .map_err(|_| REJECTED.to_string())?;
        if version != 1 {
            return Err("Unsupported local vault format; the vault was not changed.".into());
        }
        conn.query_row("SELECT COUNT(*) FROM secrets", [], |r| r.get::<_, i64>(0))
            .map_err(|_| REJECTED.to_string())?;
        Ok(conn)
    }

    /// Verify the password even when this process already has an unlocked connection.
    pub fn unlock(&self, password: &str) -> Result<(), String> {
        let mut held = self
            .connection
            .lock()
            .map_err(|_| "Local vault lock poisoned")?;
        *held = Some(self.open(password)?);
        Ok(())
    }

    /// Publish a fully initialized encrypted vault without replacing any existing file.
    pub fn create(&self, password: &str) -> Result<(), String> {
        let mut held = self
            .connection
            .lock()
            .map_err(|_| "Local vault lock poisoned")?;
        if self.path.exists() {
            *held = Some(self.open(password)?);
            return Ok(());
        }
        let temporary = self
            .path
            .with_extension(format!("{}.tmp", uuid::Uuid::new_v4()));
        let result = (|| {
            crate::file_mode::create_owner_only_file(&temporary)?;
            let conn = Connection::open(&temporary).map_err(|e| e.to_string())?;
            configure(&conn, password)?;
            conn.execute_batch(
                "PRAGMA journal_mode = DELETE; PRAGMA synchronous = FULL;
                CREATE TABLE secrets (name TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
                PRAGMA user_version = 1;",
            )
            .map_err(|_| "Could not initialize encrypted local vault".to_string())?;
            drop(conn);
            std::fs::File::open(&temporary)
                .and_then(|f| f.sync_all())
                .map_err(|e| e.to_string())?;
            // Unlike rename, hard_link never overwrites a vault created by another process.
            std::fs::hard_link(&temporary, &self.path)
                .map_err(|e| format!("Could not publish local vault: {e}"))?;
            #[cfg(unix)]
            if let Some(parent) = self.path.parent() {
                std::fs::File::open(parent)
                    .and_then(|f| f.sync_all())
                    .map_err(|e| e.to_string())?;
            }
            *held = Some(self.open(password)?);
            Ok(())
        })();
        let _ = std::fs::remove_file(&temporary);
        result
    }

    /// Rekey the vault atomically; the random keys inside it stay unchanged.
    pub fn change_password(&self, current: &str, next: &str) -> Result<(), String> {
        let mut held = self
            .connection
            .lock()
            .map_err(|_| "Local vault lock poisoned")?;
        let conn = self.open(current)?;
        // Drop other connections before rekey; no cached connection may retain the old cipher.
        *held = None;
        conn.pragma_update(None, "rekey", hex::encode(next.as_bytes()))
            .map_err(|_| "Could not change the local vault password".to_string())?;
        drop(conn);
        *held = Some(self.open(next)?);
        Ok(())
    }

    /// An adapter for one named secret, sharing the vault's unlock lifetime.
    pub fn entry(self: &Arc<Self>, name: &'static str) -> Arc<dyn KeyStore> {
        Arc::new(VaultEntry {
            vault: self.clone(),
            name,
        })
    }
}

fn configure(conn: &Connection, password: &str) -> Result<(), String> {
    // Hex is used as a text passphrase, NOT SQLCipher's x'…' raw-key syntax. SQLCipher 4
    // derives a key using its random per-file salt and 256,000 PBKDF2-HMAC-SHA512 iterations.
    conn.pragma_update(None, "key", hex::encode(password.as_bytes()))
        .map_err(|_| "Could not configure vault encryption".to_string())?;
    conn.pragma_update(None, "cipher_compatibility", 4)
        .map_err(|_| "Could not configure vault encryption".to_string())?;
    let version: String = conn
        .pragma_query_value(None, "cipher_version", |r| r.get(0))
        .map_err(|_| "SQLCipher is required for the local vault".to_string())?;
    if version.is_empty() {
        return Err("SQLCipher is required for the local vault".into());
    }
    Ok(())
}

struct VaultEntry {
    vault: Arc<PasswordVault>,
    name: &'static str,
}

impl KeyStore for VaultEntry {
    fn get(&self) -> Result<Option<String>, String> {
        let held = self
            .vault
            .connection
            .lock()
            .map_err(|_| "Local vault lock poisoned")?;
        let conn = held.as_ref().ok_or(LOCKED)?;
        conn.query_row(
            "SELECT value FROM secrets WHERE name = ?1",
            [self.name],
            |r| r.get(0),
        )
        .optional()
        .map_err(|_| "Could not read local vault secret".into())
    }

    fn set(&self, value: &str) -> Result<(), String> {
        let held = self
            .vault
            .connection
            .lock()
            .map_err(|_| "Local vault lock poisoned")?;
        let conn = held.as_ref().ok_or(LOCKED)?;
        conn.execute(
            "INSERT INTO secrets(name, value) VALUES (?1, ?2)
            ON CONFLICT(name) DO UPDATE SET value = excluded.value",
            params![self.name, value],
        )
        .map_err(|_| "Could not save local vault secret".to_string())?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encrypted_secrets_survive_restart_and_password_change() {
        let dir = std::env::temp_dir().join(format!("dn-vault-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("vault.db");
        let vault = Arc::new(PasswordVault::new(path.clone()));
        vault.create("first synthetic password").unwrap();
        let secret = "synthetic-secret-that-must-not-be-plaintext";
        vault.entry("host").set(secret).unwrap();
        drop(vault);

        let bytes = std::fs::read(&path).unwrap();
        assert!(!bytes.windows(secret.len()).any(|w| w == secret.as_bytes()));
        let vault = Arc::new(PasswordVault::new(path.clone()));
        let entry = vault.entry("host");
        assert_eq!(
            (
                entry.get().is_err(),
                vault.unlock("wrong password").is_err(),
                std::fs::read(&path).unwrap()
            ),
            (true, true, bytes),
        );
        vault.unlock("first synthetic password").unwrap();
        // A wrong current password must not invalidate the active connection.
        assert!(vault.change_password("wrong", "replacement").is_err());
        vault
            .change_password("first synthetic password", "next synthetic password")
            .unwrap();
        vault.lock();
        assert_eq!(
            (
                entry.get().is_err(),
                vault.unlock("first synthetic password").is_err()
            ),
            (true, true),
        );
        drop(entry);
        drop(vault);
        let reopened = Arc::new(PasswordVault::new(path));
        reopened.unlock("next synthetic password").unwrap();
        assert_eq!(
            reopened.entry("host").get().unwrap().as_deref(),
            Some(secret)
        );
        drop(reopened);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn create_never_replaces_an_existing_unreadable_vault() {
        let path = std::env::temp_dir().join(format!("dn-vault-corrupt-{}", uuid::Uuid::new_v4()));
        let bytes = b"unreadable existing encrypted vault";
        std::fs::write(&path, bytes).unwrap();
        let vault = PasswordVault::new(path.clone());
        assert_eq!(
            (
                vault.create("password").is_err(),
                std::fs::read(&path).unwrap()
            ),
            (true, bytes.to_vec()),
        );
        std::fs::remove_file(path).unwrap();
    }
}
