use crate::state::{AppState, random_hex};
use chrono::{DateTime, Duration, Local, TimeZone, Utc};
use rusqlite::{Connection, OptionalExtension, params};
use scrypt::{Params, scrypt};
use serde::{Deserialize, Serialize};
use std::path::Path;
use subtle::ConstantTimeEq;
use tauri::{Emitter, State};
use ts_rs::TS;
use unicode_normalization::UnicodeNormalization;
use uuid::Uuid;

const CREDENTIAL_PROVIDER_ID: &str = "credential";
const RATE_LIMIT_WINDOW_MS: i64 = 60_000;
const RATE_LIMIT_MAX_FAILURES: u32 = 5;
const MIN_PASSWORD_CHARS: usize = 8;
const MAX_PASSWORD_CHARS: usize = 256;

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct AuthUser {
    pub id: String,
    pub name: String,
    pub email: String,
    pub email_verified: bool,
    pub image: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct AuthSession {
    pub id: String,
    pub user_id: String,
    pub expires_at: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct AuthResult {
    pub user: AuthUser,
    pub session: AuthSession,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct SessionValidationResult {
    pub user: Option<AuthUser>,
    pub session: Option<AuthSession>,
    pub is_locked: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct OwnerInfo {
    pub exists: bool,
    #[serde(default)]
    #[serde(skip_serializing_if = "Option::is_none")]
    pub email: Option<String>,
    #[serde(default)]
    #[serde(skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
}

#[derive(Debug, Deserialize, TS)]
#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase")]
pub struct SignUpInput {
    pub name: String,
    pub email: String,
    pub password: String,
}

#[derive(Debug, Deserialize, TS)]
#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase")]
pub struct LoginInput {
    pub email: String,
    pub password: String,
}

#[derive(Debug, Deserialize, TS)]
#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase")]
pub struct ChangePasswordInput {
    pub current_password: String,
    pub new_password: String,
}

fn open_auth_db(
    databases_dir: &Path,
    keys: &dyn crate::auth_crypto::KeyStore,
) -> Result<Connection, String> {
    let db_path = databases_dir.join("auth.db");
    crate::state::restrict_sqlite_files_to_owner(&db_path)?;
    let conn = crate::auth_crypto::open_encrypted(&db_path, keys)?;
    conn.execute_batch(
        "PRAGMA journal_mode = WAL;
         PRAGMA foreign_keys = ON;
         CREATE TABLE IF NOT EXISTS user (
             id TEXT PRIMARY KEY NOT NULL,
             name TEXT NOT NULL,
             email TEXT NOT NULL UNIQUE,
             email_verified INTEGER NOT NULL DEFAULT 1,
             image TEXT,
             created_at INTEGER NOT NULL,
             updated_at INTEGER NOT NULL
         );
         CREATE TABLE IF NOT EXISTS account (
             id TEXT PRIMARY KEY NOT NULL,
             account_id TEXT NOT NULL,
             provider_id TEXT NOT NULL,
             user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
             password TEXT,
             created_at INTEGER NOT NULL,
             updated_at INTEGER NOT NULL
         );
         CREATE TABLE IF NOT EXISTS session (
             id TEXT PRIMARY KEY NOT NULL,
             token TEXT NOT NULL UNIQUE,
             user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
             expires_at INTEGER NOT NULL,
             created_at INTEGER NOT NULL,
             updated_at INTEGER NOT NULL,
             ip_address TEXT,
             user_agent TEXT
         );",
    )
    .map_err(|e| format!("Failed to initialize auth.db schema: {e}"))?;
    Ok(conn)
}

// Old encryption keys cannot be inferred from a login password. Never generate replacements over
// existing encrypted files, and never silently migrate them.
fn check_local_vault_installation(state: &AppState) -> Result<(), String> {
    let Some(vault) = &state.password_vault else {
        return Ok(());
    };
    if vault.exists() {
        return Ok(());
    }
    let auth_path = state.databases_dir.join("auth.db");
    let has_auth = match std::fs::metadata(auth_path) {
        Ok(meta) => meta.len() > 0,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => false,
        Err(e) => return Err(e.to_string()),
    };
    let has_datasets = std::fs::read_dir(state.data_dir.join("data-navigator/datasets"))
        .map_err(|e| e.to_string())?
        .next()
        .transpose()
        .map_err(|e| e.to_string())?
        .is_some();
    if has_auth || has_datasets || state.data_dir.join(".host-secret").exists() {
        return Err("This installation has older encrypted data but no local vault. Its original keys are required to migrate it. Existing files were left untouched.".into());
    }
    Ok(())
}

async fn unlock_local_vault(state: &AppState, password: &str, create: bool) -> Result<(), String> {
    let Some(vault) = &state.password_vault else {
        return Ok(());
    };
    check_local_vault_installation(state)?;
    let vault = vault.clone();
    let password: String = password.nfkc().collect();
    tokio::task::spawn_blocking(move || {
        if create {
            vault.create(&password)
        } else {
            vault.unlock(&password)
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Reports setup/migration readiness; a password vault is unlocked only during authentication.
/// `ready` or a locked reason; the renderer shows the recovery step for the latter.
#[tauri::command]
pub fn auth_db_status(state: State<'_, AppState>) -> Result<String, String> {
    if state.password_vault.is_some() {
        return Ok(match check_local_vault_installation(&state) {
            Ok(()) => "ready".into(),
            Err(message) => format!("locked: {message}"),
        });
    }
    if let Err(message) = state.host_secret() {
        return Ok(format!("locked: {message}"));
    }
    let path = state.databases_dir.join("auth.db");
    if !path.exists() {
        return Ok("ready".into());
    }
    match crate::auth_crypto::open_encrypted(&path, state.auth_keys.as_ref()) {
        Ok(_) => Ok("ready".into()),
        Err(message) => Ok(format!("locked: {message}")),
    }
}

/// Retry the password-encrypted local vault after a failed unlock.
#[tauri::command]
pub fn vault_retry(state: State<'_, AppState>) -> Result<String, String> {
    state.retry_host_storage();
    state.auth_keys.retry();
    state.ca_keys.retry();
    auth_db_status(state)
}

/// Explicit recovery for an encrypted auth.db whose key is not in the local vault: the supplied
/// key (64 hex characters) is stored only if it really opens the database and its key store is unlocked.
#[tauri::command]
pub fn auth_recover_key(key: String, state: State<'_, AppState>) -> Result<(), String> {
    check_rate_limit(&state)?;
    let res = crate::auth_crypto::recover_with_key(
        &state.databases_dir.join("auth.db"),
        state.auth_keys.as_ref(),
        key.trim(),
    );
    if res.is_err() {
        record_auth_failure(&state);
    }
    res
}

/// Hash password using scrypt (N=16384, r=16, p=1, NFKC) — 100% compatible with Better Auth & Electron auth-store.
pub fn hash_password(plaintext: &str) -> Result<String, String> {
    let salt = random_hex(16);
    let normalized: String = plaintext.nfkc().collect();
    let params = Params::new(14, 16, 1, 64).map_err(|e| e.to_string())?;
    let mut output = [0u8; 64];
    scrypt(normalized.as_bytes(), salt.as_bytes(), &params, &mut output)
        .map_err(|e| format!("scrypt failed: {e}"))?;
    Ok(format!("{salt}:{}", hex::encode(output)))
}

/// Constant-time password verification supporting `salt:key` (r=16) and legacy `scrypt$salt$key` (r=8).
pub fn verify_password(candidate: &str, stored_hash: &str) -> bool {
    let (is_legacy, salt_hex, key_hex) = if let Some(rest) = stored_hash.strip_prefix("scrypt$") {
        let parts: Vec<&str> = rest.split('$').collect();
        if parts.len() != 2 {
            return false;
        }
        (true, parts[0], parts[1])
    } else if let Some((s, k)) = stored_hash.split_once(':') {
        if k.contains(':') {
            return false;
        }
        (false, s, k)
    } else {
        return false;
    };

    let Ok(expected) = hex::decode(key_hex) else {
        return false;
    };
    if expected.len() != 64 {
        return false;
    }

    let mut actual = [0u8; 64];
    if is_legacy {
        let Ok(params) = Params::new(14, 8, 1, 64) else {
            return false;
        };
        if scrypt(
            candidate.as_bytes(),
            salt_hex.as_bytes(),
            &params,
            &mut actual,
        )
        .is_err()
        {
            return false;
        }
    } else {
        let normalized: String = candidate.nfkc().collect();
        let Ok(params) = Params::new(14, 16, 1, 64) else {
            return false;
        };
        if scrypt(
            normalized.as_bytes(),
            salt_hex.as_bytes(),
            &params,
            &mut actual,
        )
        .is_err()
        {
            return false;
        }
    }

    bool::from(expected.as_slice().ct_eq(&actual))
}

fn next_local_midnight_ms() -> i64 {
    let now = Local::now();
    let tomorrow = now.date_naive() + Duration::days(1);
    let naive_midnight = tomorrow.and_hms_opt(0, 0, 0).unwrap();
    Local
        .from_local_datetime(&naive_midnight)
        .earliest()
        .map_or_else(
            || (Utc::now() + Duration::hours(24)).timestamp_millis(),
            |dt| dt.timestamp_millis(),
        )
}

fn ms_to_iso(ms: i64) -> String {
    DateTime::<Utc>::from_timestamp_millis(ms)
        .unwrap_or_else(Utc::now)
        .to_rfc3339()
}

fn check_rate_limit(state: &AppState) -> Result<(), String> {
    let mut guard = state
        .auth_lock
        .lock()
        .map_err(|_| "Auth lock poisoned".to_string())?;
    let now = Utc::now().timestamp_millis();
    if now - guard.failure_window_start_ms > RATE_LIMIT_WINDOW_MS {
        guard.failure_window_start_ms = now;
        guard.failure_count = 0;
    }
    if guard.failure_count >= RATE_LIMIT_MAX_FAILURES {
        return Err("Too many failed attempts. Wait a minute and try again.".to_string());
    }
    Ok(())
}

fn record_auth_failure(state: &AppState) {
    if let Ok(mut guard) = state.auth_lock.lock() {
        let now = Utc::now().timestamp_millis();
        if now - guard.failure_window_start_ms > RATE_LIMIT_WINDOW_MS {
            guard.failure_window_start_ms = now;
            guard.failure_count = 0;
        }
        guard.failure_count += 1;
    }
}

#[tauri::command]
pub fn auth_has_owner(state: State<'_, AppState>) -> Result<bool, String> {
    if let Some(vault) = &state.password_vault {
        check_local_vault_installation(&state)?;
        if !vault.is_unlocked() {
            return Ok(vault.exists());
        }
    }
    let conn = open_auth_db(&state.databases_dir, state.auth_keys.as_ref())?;
    let count: i64 = conn
        .query_row("SELECT COUNT(*) FROM user", [], |r| r.get(0))
        .map_err(|e| e.to_string())?;
    Ok(count > 0)
}

#[tauri::command]
pub fn auth_get_owner_info(state: State<'_, AppState>) -> Result<OwnerInfo, String> {
    if let Some(vault) = &state.password_vault {
        check_local_vault_installation(&state)?;
        if !vault.is_unlocked() {
            return Ok(OwnerInfo {
                exists: vault.exists(),
                email: None,
                name: None,
            });
        }
    }
    let conn = open_auth_db(&state.databases_dir, state.auth_keys.as_ref())?;
    let row = conn
        .query_row("SELECT email, name FROM user LIMIT 1", [], |r| {
            Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))
        })
        .optional()
        .map_err(|e| e.to_string())?;
    match row {
        Some((email, name)) => Ok(OwnerInfo {
            exists: true,
            email: Some(email),
            name: Some(name),
        }),
        None => Ok(OwnerInfo {
            exists: false,
            email: None,
            name: None,
        }),
    }
}

#[tauri::command]
pub fn auth_is_locked(state: State<'_, AppState>) -> Result<bool, String> {
    let guard = state
        .auth_lock
        .lock()
        .map_err(|_| "Auth lock poisoned".to_string())?;
    Ok(guard.is_locked)
}

#[tauri::command]
pub fn auth_lock(app: tauri::AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    let token = {
        let mut guard = state
            .auth_lock
            .lock()
            .map_err(|_| "Auth lock poisoned".to_string())?;
        guard.is_locked = true;
        guard.expires_at_ms = None;
        guard.active_token.take()
    };
    if let Ok(conn) = open_auth_db(&state.databases_dir, state.auth_keys.as_ref()) {
        if let Some(tok) = token {
            let _ = conn.execute("DELETE FROM session WHERE token = ?1", params![tok]);
        } else {
            let _ = conn.execute("DELETE FROM session", []);
        }
    }
    if let Some(vault) = &state.password_vault {
        vault.lock();
    }
    if let Ok(mut llama) = state.llama.try_lock() {
        llama.shutdown();
    }
    let _ = app.emit("auth:lock-changed", true);
    Ok(())
}

#[tauri::command]
pub async fn auth_sign_up(
    input: SignUpInput,
    state: State<'_, AppState>,
) -> Result<AuthResult, String> {
    let name = if input.name.trim().is_empty() {
        "Owner".to_string()
    } else {
        input.name.trim().chars().take(120).collect()
    };
    let email = input.email.trim().to_lowercase();
    if !email.contains('@') || email.len() > 254 {
        return Err("Enter a valid email address.".to_string());
    }
    if input.password.len() < MIN_PASSWORD_CHARS || input.password.len() > MAX_PASSWORD_CHARS {
        return Err("Password must be between 8 and 256 characters.".to_string());
    }

    check_rate_limit(&state)?;
    if let Err(error) = unlock_local_vault(&state, &input.password, true).await {
        record_auth_failure(&state);
        return Err(error);
    }
    let password = input.password.clone();
    let hashed = if state.password_vault.is_some() {
        // The vault is the password authority; there is no second hash to synchronize on rekey.
        "local-vault".to_string()
    } else {
        tokio::task::spawn_blocking(move || hash_password(&password))
            .await
            .map_err(|e| e.to_string())??
    };

    let mut conn = open_auth_db(&state.databases_dir, state.auth_keys.as_ref())?;
    let tx = conn
        .transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)
        .map_err(|e| e.to_string())?;

    let existing: i64 = tx
        .query_row("SELECT COUNT(*) FROM user", [], |r| r.get(0))
        .map_err(|e| e.to_string())?;
    if existing > 0 {
        return Err("An owner account is already registered on this installation.".to_string());
    }

    let user_id = Uuid::new_v4().to_string();
    let account_id = Uuid::new_v4().to_string();
    let session_id = Uuid::new_v4().to_string();
    let token = random_hex(32);
    let now_ms = Utc::now().timestamp_millis();
    let expires_ms = next_local_midnight_ms();

    tx.execute(
        "INSERT INTO user (id, name, email, email_verified, image, created_at, updated_at)
         VALUES (?1, ?2, ?3, 1, NULL, ?4, ?4)",
        params![user_id, name, email, now_ms],
    )
    .map_err(|e| e.to_string())?;

    tx.execute(
        "INSERT INTO account (id, account_id, provider_id, user_id, password, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?2, ?4, ?5, ?5)",
        params![account_id, user_id, CREDENTIAL_PROVIDER_ID, hashed, now_ms],
    )
    .map_err(|e| e.to_string())?;

    tx.execute(
        "INSERT INTO session (id, token, user_id, expires_at, created_at, updated_at, ip_address, user_agent)
         VALUES (?1, ?2, ?3, ?4, ?5, ?5, '127.0.0.1', 'DataNavigator Desktop')",
        params![session_id, token, user_id, expires_ms, now_ms],
    )
    .map_err(|e| e.to_string())?;

    tx.commit().map_err(|e| e.to_string())?;

    {
        let mut guard = state
            .auth_lock
            .lock()
            .map_err(|_| "Auth lock poisoned".to_string())?;
        guard.is_locked = false;
        guard.active_token = Some(token);
        guard.expires_at_ms = Some(expires_ms);
        guard.failure_count = 0;
    }

    let now_iso = ms_to_iso(now_ms);
    Ok(AuthResult {
        user: AuthUser {
            id: user_id.clone(),
            name,
            email,
            email_verified: true,
            image: None,
            created_at: now_iso.clone(),
            updated_at: now_iso.clone(),
        },
        session: AuthSession {
            id: session_id,
            user_id,
            expires_at: ms_to_iso(expires_ms),
            created_at: now_iso.clone(),
            updated_at: now_iso,
        },
    })
}

#[tauri::command]
pub async fn auth_login(
    input: LoginInput,
    state: State<'_, AppState>,
) -> Result<AuthResult, String> {
    check_rate_limit(&state)?;
    let email = input.email.trim().to_lowercase();
    if email.is_empty() || input.password.is_empty() || input.password.len() > MAX_PASSWORD_CHARS {
        return Err("Invalid email or password.".to_string());
    }

    if let Err(error) = unlock_local_vault(&state, &input.password, false).await {
        record_auth_failure(&state);
        return Err(error);
    }
    // A crash after publishing the vault but before committing the first account can be
    // resumed only by the same password. The vault is never overwritten to restart setup.
    if state.password_vault.is_some() && !auth_has_owner(state.clone())? {
        return auth_sign_up(
            SignUpInput {
                name: "Owner".into(),
                email: input.email,
                password: input.password,
            },
            state,
        )
        .await;
    }
    let conn = open_auth_db(&state.databases_dir, state.auth_keys.as_ref())?;
    let user_row = conn
        .query_row(
            "SELECT id, name, email, email_verified, image, created_at, updated_at FROM user WHERE email = ?1",
            params![email],
            |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, String>(2)?,
                    r.get::<_, i64>(3)? != 0,
                    r.get::<_, Option<String>>(4)?,
                    r.get::<_, i64>(5)?,
                    r.get::<_, i64>(6)?,
                ))
            },
        )
        .optional()
        .map_err(|e| e.to_string())?;

    let Some((user_id, name, user_email, email_verified, image, created_at, updated_at)) = user_row
    else {
        record_auth_failure(&state);
        return Err("Invalid email or password.".to_string());
    };

    if state.password_vault.is_none() {
        let stored_hash: Option<String> = conn
            .query_row(
                "SELECT password FROM account WHERE user_id = ?1 AND provider_id = ?2 LIMIT 1",
                params![user_id, CREDENTIAL_PROVIDER_ID],
                |r| r.get(0),
            )
            .optional()
            .map_err(|e| e.to_string())?
            .flatten();

        let Some(hash) = stored_hash else {
            record_auth_failure(&state);
            return Err("Invalid email or password.".to_string());
        };

        let candidate = input.password.clone();
        let valid = tokio::task::spawn_blocking(move || verify_password(&candidate, &hash))
            .await
            .map_err(|e| e.to_string())?;
        if !valid {
            record_auth_failure(&state);
            return Err("Invalid email or password.".to_string());
        }
    }

    let now_ms = Utc::now().timestamp_millis();
    let expires_ms = next_local_midnight_ms();
    let session_id = Uuid::new_v4().to_string();
    let token = random_hex(32);

    let _ = conn.execute("DELETE FROM session WHERE expires_at < ?1", params![now_ms]);
    conn.execute(
        "INSERT INTO session (id, token, user_id, expires_at, created_at, updated_at, ip_address, user_agent)
         VALUES (?1, ?2, ?3, ?4, ?5, ?5, '127.0.0.1', 'DataNavigator Desktop')",
        params![session_id, token, user_id, expires_ms, now_ms],
    )
    .map_err(|e| e.to_string())?;

    {
        let mut guard = state
            .auth_lock
            .lock()
            .map_err(|_| "Auth lock poisoned".to_string())?;
        guard.is_locked = false;
        guard.active_token = Some(token);
        guard.expires_at_ms = Some(expires_ms);
        guard.failure_count = 0;
    }

    let now_iso = ms_to_iso(now_ms);
    Ok(AuthResult {
        user: AuthUser {
            id: user_id.clone(),
            name,
            email: user_email,
            email_verified,
            image,
            created_at: ms_to_iso(created_at),
            updated_at: ms_to_iso(updated_at),
        },
        session: AuthSession {
            id: session_id,
            user_id,
            expires_at: ms_to_iso(expires_ms),
            created_at: now_iso.clone(),
            updated_at: now_iso,
        },
    })
}

#[tauri::command]
pub fn auth_get_session(state: State<'_, AppState>) -> Result<SessionValidationResult, String> {
    let (is_locked, token) = {
        let guard = state
            .auth_lock
            .lock()
            .map_err(|_| "Auth lock poisoned".to_string())?;
        (guard.is_locked, guard.active_token.clone())
    };
    if is_locked || token.is_none() {
        return Ok(SessionValidationResult {
            user: None,
            session: None,
            is_locked,
        });
    }
    let token = token.unwrap();
    let conn = open_auth_db(&state.databases_dir, state.auth_keys.as_ref())?;
    let row = conn
        .query_row(
            "SELECT s.id, s.user_id, s.expires_at, s.created_at, s.updated_at,
                    u.name, u.email, u.email_verified, u.image, u.created_at, u.updated_at
             FROM session s JOIN user u ON u.id = s.user_id
             WHERE s.token = ?1 LIMIT 1",
            params![token],
            |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, i64>(2)?,
                    r.get::<_, i64>(3)?,
                    r.get::<_, i64>(4)?,
                    r.get::<_, String>(5)?,
                    r.get::<_, String>(6)?,
                    r.get::<_, i64>(7)? != 0,
                    r.get::<_, Option<String>>(8)?,
                    r.get::<_, i64>(9)?,
                    r.get::<_, i64>(10)?,
                ))
            },
        )
        .optional()
        .map_err(|e| e.to_string())?;

    let Some((sid, uid, exp_ms, sc, su, name, email, verified, image, uc, uu)) = row else {
        return Ok(SessionValidationResult {
            user: None,
            session: None,
            is_locked: false,
        });
    };

    if exp_ms <= Utc::now().timestamp_millis() {
        let _ = conn.execute("DELETE FROM session WHERE id = ?1", params![sid]);
        if let Ok(mut guard) = state.auth_lock.lock() {
            guard.is_locked = true;
            guard.active_token = None;
            guard.expires_at_ms = None;
        }
        return Ok(SessionValidationResult {
            user: None,
            session: None,
            is_locked: true,
        });
    }

    Ok(SessionValidationResult {
        is_locked: false,
        user: Some(AuthUser {
            id: uid.clone(),
            name,
            email,
            email_verified: verified,
            image,
            created_at: ms_to_iso(uc),
            updated_at: ms_to_iso(uu),
        }),
        session: Some(AuthSession {
            id: sid,
            user_id: uid,
            expires_at: ms_to_iso(exp_ms),
            created_at: ms_to_iso(sc),
            updated_at: ms_to_iso(su),
        }),
    })
}

#[tauri::command]
pub fn auth_logout(app: tauri::AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    auth_lock(app, state)
}

#[tauri::command]
pub async fn auth_change_password(
    input: ChangePasswordInput,
    state: State<'_, AppState>,
) -> Result<(), String> {
    state.ensure_unlocked()?;
    check_rate_limit(&state)?;
    if input.new_password.len() < MIN_PASSWORD_CHARS
        || input.new_password.len() > MAX_PASSWORD_CHARS
    {
        return Err("New password must be between 8 and 256 characters.".to_string());
    }
    let active_token = {
        let guard = state
            .auth_lock
            .lock()
            .map_err(|_| "Auth lock poisoned".to_string())?;
        guard.active_token.clone().ok_or("No active session.")?
    };

    let mut conn = open_auth_db(&state.databases_dir, state.auth_keys.as_ref())?;
    let (account_id, user_id, stored_hash): (String, String, String) = conn
        .query_row(
            "SELECT a.id, a.user_id, a.password
             FROM session s
             JOIN account a ON a.user_id = s.user_id AND a.provider_id = ?2
             WHERE s.token = ?1 LIMIT 1",
            params![active_token, CREDENTIAL_PROVIDER_ID],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .map_err(|_| "Authentication required to change password.".to_string())?;

    if let Some(vault) = &state.password_vault {
        if input.current_password.is_empty() || input.current_password.len() > MAX_PASSWORD_CHARS {
            return Err("Current password is not correct.".into());
        }
        let vault = vault.clone();
        let current: String = input.current_password.nfkc().collect();
        let next: String = input.new_password.nfkc().collect();
        let result = tokio::task::spawn_blocking(move || vault.change_password(&current, &next))
            .await
            .map_err(|e| e.to_string())?;
        if let Err(error) = result {
            record_auth_failure(&state);
            return Err(error);
        }
        // Session cleanup is independent of the atomic vault rekey. A cleanup error must not
        // misreport a completed password change as a failed one.
        let _ = conn.execute(
            "DELETE FROM session WHERE user_id = ?1 AND token != ?2",
            params![user_id, active_token],
        );
        if let Ok(mut guard) = state.auth_lock.lock() {
            guard.failure_count = 0;
        }
        return Ok(());
    }

    let current = input.current_password.clone();
    let ok = tokio::task::spawn_blocking(move || verify_password(&current, &stored_hash))
        .await
        .map_err(|e| e.to_string())?;
    if !ok {
        record_auth_failure(&state);
        return Err("Current password is not correct.".to_string());
    }

    let next_pw = input.new_password.clone();
    let new_hash = tokio::task::spawn_blocking(move || hash_password(&next_pw))
        .await
        .map_err(|e| e.to_string())??;

    let now_ms = Utc::now().timestamp_millis();
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    tx.execute(
        "UPDATE account SET password = ?1, updated_at = ?2 WHERE id = ?3",
        params![new_hash, now_ms, account_id],
    )
    .map_err(|e| e.to_string())?;
    tx.execute(
        "DELETE FROM session WHERE user_id = ?1 AND token != ?2",
        params![user_id, active_token],
    )
    .map_err(|e| e.to_string())?;
    tx.commit().map_err(|e| e.to_string())?;

    if let Ok(mut guard) = state.auth_lock.lock() {
        guard.failure_count = 0;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn scrypt_hash_and_verify_roundtrip() {
        let h = hash_password("StrongPass123!").unwrap();
        assert!(h.contains(':'));
        assert!(verify_password("StrongPass123!", &h));
        assert!(!verify_password("WrongPass", &h));
    }

    use std::path::PathBuf;
    use tauri::{
        Manager,
        test::{MockRuntime, mock_app},
    };

    /// Fresh isolated app data directory with a managed `AppState`; removed on drop.
    struct Fixture {
        app: tauri::App<MockRuntime>,
        dir: PathBuf,
    }

    impl Fixture {
        fn new() -> Self {
            let dir = std::env::temp_dir().join(format!("dn-auth-test-{}", Uuid::new_v4()));
            let app = mock_app();
            app.manage(
                AppState::with_key_stores(
                    dir.clone(),
                    std::sync::Arc::new(crate::auth_crypto::MemoryKeyStore::new()),
                    std::sync::Arc::new(crate::auth_crypto::MemoryKeyStore::new()),
                    std::sync::Arc::new(crate::auth_crypto::MemoryKeyStore::new()),
                )
                .expect("isolated app state"),
            );
            Self { app, dir }
        }

        fn state(&self) -> State<'_, AppState> {
            self.app.state::<AppState>()
        }

        fn lock_without_app_handle(&self) {
            let state = self.state();
            let mut guard = state.auth_lock.lock().unwrap();
            guard.is_locked = true;
            guard.active_token = None;
        }
    }

    impl Drop for Fixture {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.dir);
        }
    }

    #[test]
    fn unavailable_host_storage_opens_locked_and_explicit_retry_recovers() {
        use crate::auth_crypto::{KeyStore, MemoryKeyStore};
        use std::sync::{Arc, atomic::Ordering};

        let dir = std::env::temp_dir().join(format!("dn-host-startup-{}", Uuid::new_v4()));
        let host_keys = Arc::new(MemoryKeyStore::new());
        host_keys.unavailable.store(true, Ordering::SeqCst);
        let app = mock_app();
        app.manage(
            AppState::with_key_stores(
                dir.clone(),
                Arc::new(MemoryKeyStore::new()),
                host_keys.clone(),
                Arc::new(MemoryKeyStore::new()),
            )
            .expect("unavailable vault must not prevent app setup"),
        );
        let fixture = Fixture { app, dir };
        let status = auth_db_status(fixture.state()).unwrap();
        assert_eq!(
            (
                status.starts_with("locked: The host secret is locked:"),
                fixture.state().duckdb().is_err(),
                fixture.dir.join("databases/auth.db").exists()
            ),
            (true, true, false),
        );
        host_keys.unavailable.store(false, Ordering::SeqCst);
        assert_eq!(
            (
                vault_retry(fixture.state()).unwrap(),
                fixture.state().host_secret().unwrap() == host_keys.get().unwrap().unwrap(),
                fixture.state().duckdb().is_ok()
            ),
            ("ready".to_string(), true, true),
        );
    }

    fn local_fixture_at(dir: PathBuf) -> Fixture {
        let app = mock_app();
        app.manage(AppState::new(dir.clone()).unwrap());
        Fixture { app, dir }
    }

    // Production constructor uses only the password vault. Exercise actual SQLCipher files and
    // auth commands, not key-store mocks.
    #[tokio::test]
    async fn local_vault_signup_restart_login_and_password_change() {
        let dir = std::env::temp_dir().join(format!("dn-local-auth-{}", Uuid::new_v4()));
        let mut fx = local_fixture_at(dir.clone());
        assert_eq!(
            (
                auth_db_status(fx.state()).unwrap(),
                auth_has_owner(fx.state()).unwrap()
            ),
            ("ready".to_string(), false)
        );
        auth_sign_up(sign_up_input(), fx.state()).await.unwrap();
        let host_secret = fx.state().host_secret().unwrap();
        let auth_key = fx.state().auth_keys.get().unwrap();
        fx.state().ca_keys.set("synthetic CA private key").unwrap();
        // Replace the managed application, preserving its on-disk files.
        let old_app = std::mem::replace(&mut fx.app, mock_app());
        drop(old_app);
        fx.app.manage(AppState::new(dir.clone()).unwrap());
        assert_eq!(
            (
                auth_get_owner_info(fx.state()).unwrap().exists,
                auth_db_status(fx.state()).unwrap()
            ),
            (true, "ready".into())
        );
        assert!(
            auth_login(login_input("WrongPass123!"), fx.state())
                .await
                .is_err()
        );
        auth_login(login_input("Synthetic-Pass-2026!"), fx.state())
            .await
            .unwrap();
        auth_change_password(
            ChangePasswordInput {
                current_password: "Synthetic-Pass-2026!".into(),
                new_password: "New-Synthetic-Pass!".into(),
            },
            fx.state(),
        )
        .await
        .unwrap();
        let old_app = std::mem::replace(&mut fx.app, mock_app());
        drop(old_app);
        fx.app.manage(AppState::new(dir).unwrap());
        assert!(
            auth_login(login_input("Synthetic-Pass-2026!"), fx.state())
                .await
                .is_err()
        );
        auth_login(login_input("New-Synthetic-Pass!"), fx.state())
            .await
            .unwrap();
        assert_eq!(
            (
                fx.state().host_secret().unwrap(),
                fx.state().auth_keys.get().unwrap(),
                fx.state().ca_keys.get().unwrap()
            ),
            (
                host_secret,
                auth_key,
                Some("synthetic CA private key".into())
            )
        );
    }

    #[tokio::test]
    async fn local_vault_preserves_legacy_data_without_touching_other_stores() {
        let dir = std::env::temp_dir().join(format!("dn-local-legacy-{}", Uuid::new_v4()));
        let fx = local_fixture_at(dir);
        let path = fx.dir.join("databases/auth.db");
        let original = b"synthetic encrypted legacy database";
        std::fs::write(&path, original).unwrap();
        assert_eq!(
            (
                auth_db_status(fx.state()).unwrap().starts_with("locked:"),
                auth_sign_up(sign_up_input(), fx.state()).await.is_err(),
                fx.dir.join("local-vault.db").exists(),
                std::fs::read(path).unwrap()
            ),
            (true, true, false, original.to_vec())
        );
    }

    #[tokio::test]
    async fn local_vault_resumes_interrupted_first_account_creation() {
        let dir = std::env::temp_dir().join(format!("dn-local-resume-{}", Uuid::new_v4()));
        let fx = local_fixture_at(dir);
        fx.state()
            .password_vault
            .as_ref()
            .unwrap()
            .create("Synthetic-Pass-2026!")
            .unwrap();
        assert!(
            auth_login(login_input("WrongPass123!"), fx.state())
                .await
                .is_err()
        );
        auth_login(login_input("Synthetic-Pass-2026!"), fx.state())
            .await
            .unwrap();
        assert!(auth_has_owner(fx.state()).unwrap());
    }

    fn sign_up_input() -> SignUpInput {
        SignUpInput {
            name: "Test Owner".into(),
            email: "Owner@Example.Test".into(),
            password: "Synthetic-Pass-2026!".into(),
        }
    }

    fn login_input(password: &str) -> LoginInput {
        LoginInput {
            email: "owner@example.test".into(),
            password: password.into(),
        }
    }

    #[test]
    fn sign_up_creates_the_only_owner_and_unlocks() {
        let fx = Fixture::new();
        assert!(!auth_has_owner(fx.state()).unwrap());
        assert!(auth_is_locked(fx.state()).unwrap());

        let result = tauri::async_runtime::block_on(auth_sign_up(sign_up_input(), fx.state()))
            .expect("sign up");
        assert_eq!(result.user.email, "owner@example.test");
        assert!(auth_has_owner(fx.state()).unwrap());
        assert!(!auth_is_locked(fx.state()).unwrap());
        let session = auth_get_session(fx.state()).unwrap();
        assert_eq!(
            session.user.map(|user| user.email),
            Some("owner@example.test".to_string())
        );

        let second = tauri::async_runtime::block_on(auth_sign_up(sign_up_input(), fx.state()));
        assert!(second.is_err(), "a second owner must be rejected");
    }

    #[test]
    fn login_requires_the_stored_password_and_a_locked_session_exposes_nothing() {
        let fx = Fixture::new();
        tauri::async_runtime::block_on(auth_sign_up(sign_up_input(), fx.state())).unwrap();
        fx.lock_without_app_handle();

        let locked = auth_get_session(fx.state()).unwrap();
        assert!(locked.is_locked && locked.user.is_none() && locked.session.is_none());
        assert!(fx.state().ensure_unlocked().is_err());

        let wrong =
            tauri::async_runtime::block_on(auth_login(login_input("Wrong-Pass-2026!"), fx.state()));
        assert!(wrong.is_err());
        assert!(
            fx.state().ensure_unlocked().is_err(),
            "a failed login must stay locked"
        );

        tauri::async_runtime::block_on(auth_login(login_input("Synthetic-Pass-2026!"), fx.state()))
            .expect("login");
        assert!(fx.state().ensure_unlocked().is_ok());
    }

    #[test]
    fn repeated_failures_are_rate_limited_even_for_the_right_password() {
        let fx = Fixture::new();
        tauri::async_runtime::block_on(auth_sign_up(sign_up_input(), fx.state())).unwrap();
        fx.lock_without_app_handle();

        for _ in 0..RATE_LIMIT_MAX_FAILURES {
            assert!(
                tauri::async_runtime::block_on(auth_login(
                    login_input("Wrong-Pass-2026!"),
                    fx.state()
                ))
                .is_err()
            );
        }
        let blocked = tauri::async_runtime::block_on(auth_login(
            login_input("Synthetic-Pass-2026!"),
            fx.state(),
        ));
        assert!(blocked.unwrap_err().contains("Too many failed attempts"));
        assert!(fx.state().ensure_unlocked().is_err());
    }

    #[test]
    fn sign_up_enforces_the_password_length_floor_and_ceiling() {
        let fx = Fixture::new();
        for password in ["short", &"x".repeat(MAX_PASSWORD_CHARS + 1)] {
            let input = SignUpInput {
                password: password.to_string(),
                ..sign_up_input()
            };
            assert!(tauri::async_runtime::block_on(auth_sign_up(input, fx.state())).is_err());
        }
        assert!(
            !auth_has_owner(fx.state()).unwrap(),
            "a rejected sign-up must not create an owner"
        );
    }

    #[test]
    fn credentials_are_stored_as_scrypt_hashes_and_never_as_the_password() {
        let fx = Fixture::new();
        tauri::async_runtime::block_on(auth_sign_up(sign_up_input(), fx.state())).unwrap();
        let conn = open_auth_db(&fx.state().databases_dir, fx.state().auth_keys.as_ref()).unwrap();
        let stored: String = conn
            .query_row("SELECT password FROM account LIMIT 1", [], |row| row.get(0))
            .unwrap();
        let (salt, key) = stored.split_once(':').expect("salt:key");
        assert_eq!((salt.len(), key.len()), (32, 128));
        assert!(!stored.contains("Synthetic-Pass-2026!"));
        let token: String = conn
            .query_row("SELECT token FROM session LIMIT 1", [], |row| row.get(0))
            .unwrap();
        assert_eq!(token.len(), 64, "session tokens are 32 random bytes");
    }

    #[test]
    fn changing_the_password_needs_the_current_one_and_replaces_it() {
        let fx = Fixture::new();
        tauri::async_runtime::block_on(auth_sign_up(sign_up_input(), fx.state())).unwrap();
        let change = |current: &str, next: &str| {
            tauri::async_runtime::block_on(auth_change_password(
                ChangePasswordInput {
                    current_password: current.into(),
                    new_password: next.into(),
                },
                fx.state(),
            ))
        };
        assert!(change("Wrong-Pass-2026!", "Replacement-Pass-2026!").is_err());
        change("Synthetic-Pass-2026!", "Replacement-Pass-2026!").expect("change password");

        fx.lock_without_app_handle();
        assert!(
            tauri::async_runtime::block_on(auth_login(
                login_input("Synthetic-Pass-2026!"),
                fx.state()
            ))
            .is_err()
        );
        tauri::async_runtime::block_on(auth_login(
            login_input("Replacement-Pass-2026!"),
            fx.state(),
        ))
        .expect("login with the new password");
    }

    #[test]
    fn an_auth_database_this_build_cannot_read_fails_closed_and_is_left_untouched() {
        // Stands in for a SQLCipher/Electron-encrypted auth.db: no plaintext SQLite header.
        let fixture = Fixture::new();
        let dir = fixture.state().databases_dir.clone();
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("auth.db");
        let foreign: Vec<u8> = (0..8192u32)
            .map(|n| (n.wrapping_mul(2_654_435_761) >> 24) as u8)
            .collect();
        std::fs::write(&path, &foreign).unwrap();

        let attempts = [
            tauri::async_runtime::block_on(auth_sign_up(sign_up_input(), fixture.state())).is_err(),
            auth_has_owner(fixture.state()).is_err(),
        ];
        assert_eq!(
            (attempts, std::fs::read(&path).unwrap() == foreign),
            ([true, true], true)
        );
    }

    #[cfg(unix)]
    #[test]
    fn auth_database_files_are_owner_only_whether_created_or_pre_existing() {
        use std::os::unix::fs::PermissionsExt;
        let mode =
            |path: &std::path::Path| std::fs::metadata(path).unwrap().permissions().mode() & 0o777;

        let fresh = Fixture::new();
        tauri::async_runtime::block_on(auth_sign_up(sign_up_input(), fresh.state())).unwrap();
        let db = fresh.state().databases_dir.join("auth.db");
        assert_eq!(mode(&db), 0o600);

        // A database (and WAL sidecar) left world-readable by an earlier build is tightened on open.
        let legacy = Fixture::new();
        let dir = legacy.state().databases_dir.clone();
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("auth.db"), b"").unwrap();
        std::fs::set_permissions(dir.join("auth.db"), std::fs::Permissions::from_mode(0o644))
            .unwrap();
        assert!(!auth_has_owner(legacy.state()).unwrap());
        assert_eq!(mode(&dir.join("auth.db")), 0o600);

        for name in ["other.db", "other.db-wal", "other.db-shm"] {
            std::fs::write(dir.join(name), b"").unwrap();
            std::fs::set_permissions(dir.join(name), std::fs::Permissions::from_mode(0o644))
                .unwrap();
        }
        crate::state::restrict_sqlite_files_to_owner(&dir.join("other.db")).unwrap();
        let modes: Vec<u32> = ["other.db", "other.db-wal", "other.db-shm"]
            .iter()
            .map(|n| mode(&dir.join(n)))
            .collect();
        assert_eq!(modes, [0o600, 0o600, 0o600]);
    }
}
