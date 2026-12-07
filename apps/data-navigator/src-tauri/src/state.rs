use ts_rs::TS;
use std::collections::{HashMap, HashSet};
use std::path::PathBuf;
use std::sync::{Arc, Mutex, RwLock};
use tokio::sync::watch;

#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "lowercase")]
pub enum RuntimeMode {
    Offline,
    Online,
}

pub struct AuthLockState {
    pub is_locked: bool,
    pub active_token: Option<String>,
    pub expires_at_ms: Option<i64>,
    pub failure_count: u32,
    pub failure_window_start_ms: i64,
}

impl Default for AuthLockState {
    fn default() -> Self {
        Self {
            is_locked: true,
            active_token: None,
            expires_at_ms: None,
            failure_count: 0,
            failure_window_start_ms: 0,
        }
    }
}

/// Runtime handle of the embedded LAN hub; `hub` is `Some` exactly while it is running.
#[derive(Default)]
pub struct CollabHandle {
    pub running: bool,
    pub port: u16,
    /// Plain-HTTP/WS listener on 127.0.0.1 for this app's own renderer connection.
    pub loopback_port: u16,
    pub room: String,
    pub pairing_code: String,
    pub guest_code: String,
    pub started_at: String,
    pub advertising: bool,
    pub snapshot_path: String,
    pub hub: Option<Arc<crate::collab_hub::Hub>>,
    pub guests: Option<Arc<crate::collab_guest::GuestJoin>>,
    pub shutdown_tx: Option<watch::Sender<bool>>,
}

pub struct AppState {
    pub data_dir: PathBuf,
    pub databases_dir: PathBuf,
    pub models_dir: PathBuf,
    pub runtime_mode: RwLock<RuntimeMode>,
    pub auth_lock: Mutex<AuthLockState>,
    pub host_secret: String,
    /// Custody of the auth database key (OS keyring in production).
    pub auth_keys: Arc<dyn crate::auth_crypto::KeyStore>,
    /// Custody of the generated LAN CA private key (OS keyring in production).
    pub ca_keys: Arc<dyn crate::auth_crypto::KeyStore>,
    pub duckdb: Mutex<crate::duckdb_engine::DuckDbManager>,
    pub collab: Mutex<CollabHandle>,
    pub download_cancels: Mutex<HashMap<String, Arc<std::sync::atomic::AtomicBool>>>,
    pub granted_paths: Mutex<HashSet<PathBuf>>,
    pub granted_save_paths: Mutex<HashSet<PathBuf>>,
    pub llama: Arc<tokio::sync::Mutex<crate::ai_runtime::LlamaRuntime>>,
    pub turn_recipes: Mutex<crate::operations_metrics::TurnRecipeRegistry>,
}

impl AppState {
    pub fn new(data_dir: PathBuf) -> Result<Self, String> {
        use crate::secret_custody::{CA_KEY_ENTRY, HOST_SECRET_ENTRY, OsSecretStore};
        Self::with_key_stores(
            data_dir,
            Arc::new(crate::auth_crypto::OsKeyStore::new()),
            Arc::new(OsSecretStore::new(HOST_SECRET_ENTRY)),
            Arc::new(OsSecretStore::new(CA_KEY_ENTRY)),
        )
    }

    /// Custody injected per secret so tests never touch a real keyring.
    pub fn with_key_stores(
        data_dir: PathBuf,
        auth_keys: Arc<dyn crate::auth_crypto::KeyStore>,
        host_keys: Arc<dyn crate::auth_crypto::KeyStore>,
        ca_keys: Arc<dyn crate::auth_crypto::KeyStore>,
    ) -> Result<Self, String> {
        let databases_dir = data_dir.join("databases");
        let datasets_dir = data_dir.join("data-navigator").join("datasets");
        let models_dir = data_dir.join("models");

        std::fs::create_dir_all(&databases_dir).map_err(|e| e.to_string())?;
        std::fs::create_dir_all(&datasets_dir).map_err(|e| e.to_string())?;
        std::fs::create_dir_all(&models_dir).map_err(|e| e.to_string())?;

        let host_secret = crate::secret_custody::resolve_host_secret(
            &data_dir,
            &datasets_dir,
            host_keys.as_ref(),
        )?;
        let duckdb = crate::duckdb_engine::DuckDbManager::new(datasets_dir.clone(), &host_secret)?;

        Ok(Self {
            data_dir,
            databases_dir,
            models_dir,
            runtime_mode: RwLock::new(RuntimeMode::Offline),
            auth_lock: Mutex::new(AuthLockState::default()),
            host_secret,
            auth_keys,
            ca_keys,
            duckdb: Mutex::new(duckdb),
            collab: Mutex::new(CollabHandle::default()),
            download_cancels: Mutex::new(HashMap::new()),
            granted_paths: Mutex::new(HashSet::new()),
            granted_save_paths: Mutex::new(HashSet::new()),
            llama: Arc::new(tokio::sync::Mutex::new(
                crate::ai_runtime::LlamaRuntime::default(),
            )),
            turn_recipes: Mutex::new(crate::operations_metrics::TurnRecipeRegistry::default()),
        })
    }

    /// Enforce authentication perimeter and session expiry on every post-auth Tauri command.
    pub fn ensure_unlocked(&self) -> Result<(), String> {
        let mut guard = self
            .auth_lock
            .lock()
            .map_err(|_| "Auth lock poisoned".to_string())?;
        if guard.is_locked {
            return Err("Application is locked. Authenticate to continue.".to_string());
        }
        if let Some(exp) = guard.expires_at_ms {
            if chrono::Utc::now().timestamp_millis() >= exp {
                guard.is_locked = true;
                guard.active_token = None;
                guard.expires_at_ms = None;
                return Err("Session expired. Authenticate to continue.".to_string());
            }
        }
        Ok(())
    }

    pub fn ensure_online(&self) -> Result<(), String> {
        let mode = *self
            .runtime_mode
            .read()
            .map_err(|_| "Runtime mode poisoned".to_string())?;
        if mode != RuntimeMode::Online {
            return Err("This action requires Online mode.".to_string());
        }
        Ok(())
    }
}

pub use dn_security::file_mode::{random_hex, restrict_sqlite_files_to_owner};
