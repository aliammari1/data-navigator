//! Typed oRPC router over Tauri IPC (`plugin:orpc|handle_rpc`).
//!
//! Unified typed RPC surface over Tauri IPC for runtime, auth, settings,
//! analytics, collaboration/TLS, telecom spec, voice, sandbox, pyodide,
//! filesystem, RAG search, and model management operations.
use ts_rs::TS;

use crate::state::{AppState, RuntimeMode};
use orpc::{Identity, ORPCError, Router, os, router};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

#[derive(Clone)]
pub struct AppRpcCtx {
    pub app: AppHandle,
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[ts(export)]
struct SetModeInput {
    mode: RuntimeMode,
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[ts(export)]
struct SettingsKeyInput {
    namespace: String,
    key: String,
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[ts(export)]
struct SettingsSetInput {
    namespace: String,
    key: String,
    value: serde_json::Value,
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[ts(export)]
struct SettingsExportInput {
    namespace: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[ts(export)]
struct AuditLogsInput {
    limit: Option<i64>,
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[ts(export)]
struct SubInput {
    sub: String,
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[ts(export)]
struct RawYamlInput {
    raw_yaml: String,
    expected_yaml: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[ts(export)]
struct SpecRevisionInput {
    expected_yaml: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[ts(export)]
struct FilePathInput {
    file_path: String,
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[ts(export)]
struct OptionalDirInput {
    dir: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[ts(export)]
struct DirInput {
    dir: String,
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[ts(export)]
struct RagSearchInput {
    query: String,
    limit: Option<usize>,
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[ts(export)]
struct DocIdInput {
    doc_id: String,
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[ts(export)]
struct RequestIdInput {
    request_id: String,
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[ts(export)]
struct KeyInput {
    key: String,
}

fn app_state(ctx: &AppRpcCtx) -> Result<tauri::State<'_, AppState>, ORPCError> {
    ctx.app
        .try_state::<AppState>()
        .ok_or_else(|| ORPCError::internal_server_error("AppState is not initialized"))
}

// ── Runtime ────────────────────────────────────────────────────────────────

async fn runtime_get_mode(ctx: AppRpcCtx, _input: ()) -> Result<RuntimeMode, ORPCError> {
    let state = app_state(&ctx)?;
    let guard = state
        .runtime_mode
        .read()
        .map_err(|_| ORPCError::internal_server_error("Runtime mode lock poisoned"))?;
    Ok(*guard)
}

async fn runtime_set_mode(ctx: AppRpcCtx, input: SetModeInput) -> Result<RuntimeMode, ORPCError> {
    let state = app_state(&ctx)?;
    state
        .ensure_unlocked()
        .map_err(ORPCError::internal_server_error)?;
    {
        let mut guard = state
            .runtime_mode
            .write()
            .map_err(|_| ORPCError::internal_server_error("Runtime mode lock poisoned"))?;
        *guard = input.mode;
    }
    if input.mode == RuntimeMode::Offline {
        if let Ok(mut collab) = state.collab.lock() {
            if let Some(tx) = collab.shutdown_tx.take() {
                let _ = tx.send(true);
            }
            collab.running = false;
            collab.port = 0;
        }
    }
    Ok(input.mode)
}

// ── Auth ───────────────────────────────────────────────────────────────────

async fn auth_has_owner(ctx: AppRpcCtx, _input: ()) -> Result<bool, ORPCError> {
    let state = app_state(&ctx)?;
    crate::auth::auth_has_owner(state).map_err(ORPCError::internal_server_error)
}

async fn auth_get_owner_info(
    ctx: AppRpcCtx,
    _input: (),
) -> Result<crate::auth::OwnerInfo, ORPCError> {
    let state = app_state(&ctx)?;
    crate::auth::auth_get_owner_info(state).map_err(ORPCError::internal_server_error)
}

async fn auth_is_locked(ctx: AppRpcCtx, _input: ()) -> Result<bool, ORPCError> {
    let state = app_state(&ctx)?;
    let guard = state
        .auth_lock
        .lock()
        .map_err(|_| ORPCError::internal_server_error("Auth lock poisoned"))?;
    Ok(guard.is_locked)
}

async fn auth_lock(ctx: AppRpcCtx, _input: ()) -> Result<(), ORPCError> {
    let state = app_state(&ctx)?;
    crate::auth::auth_lock(ctx.app.clone(), state).map_err(ORPCError::internal_server_error)
}

async fn auth_logout(ctx: AppRpcCtx, _input: ()) -> Result<(), ORPCError> {
    let state = app_state(&ctx)?;
    crate::auth::auth_logout(ctx.app.clone(), state).map_err(ORPCError::internal_server_error)
}

async fn auth_db_status(ctx: AppRpcCtx, _input: ()) -> Result<String, ORPCError> {
    let state = app_state(&ctx)?;
    crate::auth::auth_db_status(state).map_err(ORPCError::internal_server_error)
}

// ── Settings & Analytics ───────────────────────────────────────────────────

async fn settings_get(
    ctx: AppRpcCtx,
    input: SettingsKeyInput,
) -> Result<crate::settings::SettingEntry, ORPCError> {
    let state = app_state(&ctx)?;
    crate::settings::settings_get(input.namespace, input.key, state)
        .map_err(ORPCError::internal_server_error)
}

async fn settings_set(ctx: AppRpcCtx, input: SettingsSetInput) -> Result<(), ORPCError> {
    let state = app_state(&ctx)?;
    crate::settings::settings_set(input.namespace, input.key, input.value, state)
        .map_err(ORPCError::internal_server_error)
}

async fn settings_delete(ctx: AppRpcCtx, input: SettingsKeyInput) -> Result<(), ORPCError> {
    let state = app_state(&ctx)?;
    crate::settings::settings_delete(input.namespace, input.key, state)
        .map_err(ORPCError::internal_server_error)
}

async fn settings_export(
    ctx: AppRpcCtx,
    input: SettingsExportInput,
) -> Result<std::collections::HashMap<String, serde_json::Value>, ORPCError> {
    let state = app_state(&ctx)?;
    crate::settings::settings_export(input.namespace, state)
        .map_err(ORPCError::internal_server_error)
}

async fn analytics_get_audit_logs(
    ctx: AppRpcCtx,
    input: AuditLogsInput,
) -> Result<Vec<crate::settings::AuditRecord>, ORPCError> {
    let state = app_state(&ctx)?;
    crate::settings::analytics_get_audit_logs(input.limit, state)
        .map_err(ORPCError::internal_server_error)
}

// ── Collaboration & TLS ────────────────────────────────────────────────────

async fn collab_status(
    ctx: AppRpcCtx,
    _input: (),
) -> Result<crate::collab::CollabStatus, ORPCError> {
    let state = app_state(&ctx)?;
    crate::collab::collab_status(state).map_err(ORPCError::internal_server_error)
}

async fn collab_stop(
    ctx: AppRpcCtx,
    _input: (),
) -> Result<crate::collab::CollabStopped, ORPCError> {
    let state = app_state(&ctx)?;
    crate::collab::collab_stop(state).map_err(ORPCError::internal_server_error)
}

async fn collab_get_host_secret(ctx: AppRpcCtx, _input: ()) -> Result<String, ORPCError> {
    let state = app_state(&ctx)?;
    crate::collab::collab_get_host_secret(state).map_err(ORPCError::internal_server_error)
}

async fn collab_tls_status(
    ctx: AppRpcCtx,
    _input: (),
) -> Result<crate::collab::TlsStatus, ORPCError> {
    let state = app_state(&ctx)?;
    crate::collab::collab_tls_status(state).map_err(ORPCError::internal_server_error)
}

async fn collab_provision_tls(
    ctx: AppRpcCtx,
    _input: (),
) -> Result<crate::collab::TlsStatus, ORPCError> {
    let state = app_state(&ctx)?;
    crate::collab::collab_provision_tls(state).map_err(ORPCError::internal_server_error)
}

async fn collab_export_guest_trust(ctx: AppRpcCtx, _input: ()) -> Result<String, ORPCError> {
    let state = app_state(&ctx)?;
    crate::collab::collab_export_guest_trust(state).map_err(ORPCError::internal_server_error)
}

async fn collab_guest_pending(
    ctx: AppRpcCtx,
    _input: (),
) -> Result<Vec<serde_json::Value>, ORPCError> {
    let state = app_state(&ctx)?;
    crate::collab::collab_guest_pending(state).map_err(ORPCError::internal_server_error)
}

async fn collab_guest_sessions(
    ctx: AppRpcCtx,
    _input: (),
) -> Result<Vec<serde_json::Value>, ORPCError> {
    let state = app_state(&ctx)?;
    crate::collab::collab_guest_sessions(state).map_err(ORPCError::internal_server_error)
}

async fn collab_guest_revoke(ctx: AppRpcCtx, input: SubInput) -> Result<(), ORPCError> {
    let state = app_state(&ctx)?;
    crate::collab::collab_guest_revoke(input.sub, state).map_err(ORPCError::internal_server_error)
}

// ── Telecom Spec, Voice, Sandbox, Pyodide ──────────────────────────────────

async fn telecom_spec_load(
    ctx: AppRpcCtx,
    _input: (),
) -> Result<crate::telecom_spec::TelecomSpecOverrideResponse, ORPCError> {
    let state = app_state(&ctx)?;
    crate::telecom_spec::telecom_spec_load(state).map_err(ORPCError::internal_server_error)
}

async fn telecom_spec_save(
    ctx: AppRpcCtx,
    input: RawYamlInput,
) -> Result<crate::telecom_spec::TelecomSpecOverrideResponse, ORPCError> {
    let state = app_state(&ctx)?;
    crate::telecom_spec::telecom_spec_save(input.raw_yaml, input.expected_yaml, state)
        .map_err(ORPCError::internal_server_error)
}

async fn telecom_spec_reset(
    ctx: AppRpcCtx,
    input: SpecRevisionInput,
) -> Result<crate::telecom_spec::TelecomSpecOverrideResponse, ORPCError> {
    let state = app_state(&ctx)?;
    crate::telecom_spec::telecom_spec_reset(input.expected_yaml, state)
        .map_err(ORPCError::internal_server_error)
}

async fn voice_status(ctx: AppRpcCtx, _input: ()) -> Result<crate::voice::VoiceStatus, ORPCError> {
    let state = app_state(&ctx)?;
    crate::voice::voice_status(state).map_err(ORPCError::internal_server_error)
}

async fn sandbox_status(
    ctx: AppRpcCtx,
    _input: (),
) -> Result<crate::sandbox::SandboxStatus, ORPCError> {
    let state = app_state(&ctx)?;
    crate::sandbox::sandbox_status(state).map_err(ORPCError::internal_server_error)
}

async fn pyodide_status(
    ctx: AppRpcCtx,
    _input: (),
) -> Result<crate::pyodide::PyodideStatus, ORPCError> {
    let state = app_state(&ctx)?;
    crate::pyodide::pyodide_status(state).map_err(ORPCError::internal_server_error)
}

async fn pyodide_version(ctx: AppRpcCtx, _input: ()) -> Result<String, ORPCError> {
    let state = app_state(&ctx)?;
    crate::pyodide::pyodide_version(state).map_err(ORPCError::internal_server_error)
}

async fn pyodide_cancel(ctx: AppRpcCtx, _input: ()) -> Result<(), ORPCError> {
    let state = app_state(&ctx)?;
    crate::pyodide::pyodide_cancel(state).map_err(ORPCError::internal_server_error)
}

// ── Filesystem, RAG & Models ───────────────────────────────────────────────

async fn fs_get_data_dir(ctx: AppRpcCtx, _input: ()) -> Result<String, ORPCError> {
    let state = app_state(&ctx)?;
    crate::fs_ops::fs_get_data_dir(state).map_err(ORPCError::internal_server_error)
}

async fn fs_file_exists(ctx: AppRpcCtx, input: FilePathInput) -> Result<bool, ORPCError> {
    let state = app_state(&ctx)?;
    crate::fs_ops::fs_file_exists(input.file_path, state).map_err(ORPCError::internal_server_error)
}

async fn fs_delete_file(ctx: AppRpcCtx, input: FilePathInput) -> Result<(), ORPCError> {
    let state = app_state(&ctx)?;
    crate::fs_ops::fs_delete_file(input.file_path, state).map_err(ORPCError::internal_server_error)
}

async fn fs_list_files(ctx: AppRpcCtx, input: OptionalDirInput) -> Result<Vec<String>, ORPCError> {
    let state = app_state(&ctx)?;
    crate::fs_ops::fs_list_files(input.dir, state).map_err(ORPCError::internal_server_error)
}

async fn fs_list_files_recursive(
    ctx: AppRpcCtx,
    input: DirInput,
) -> Result<Vec<String>, ORPCError> {
    let state = app_state(&ctx)?;
    crate::fs_ops::fs_list_files_recursive(input.dir, state)
        .map_err(ORPCError::internal_server_error)
}

async fn rag_search(
    ctx: AppRpcCtx,
    input: RagSearchInput,
) -> Result<Vec<crate::search_rag::RagSearchHit>, ORPCError> {
    let state = app_state(&ctx)?;
    crate::search_rag::rag_search(input.query, input.limit, state)
        .map_err(ORPCError::internal_server_error)
}

async fn rag_delete_document(ctx: AppRpcCtx, input: DocIdInput) -> Result<(), ORPCError> {
    let state = app_state(&ctx)?;
    crate::search_rag::rag_delete_document(input.doc_id, state)
        .map_err(ORPCError::internal_server_error)
}

async fn models_list_presence(
    ctx: AppRpcCtx,
    _input: (),
) -> Result<Vec<crate::models::ModelPresenceEntry>, ORPCError> {
    let state = app_state(&ctx)?;
    crate::models::models_list_presence(state).map_err(ORPCError::internal_server_error)
}

async fn models_abort(ctx: AppRpcCtx, input: RequestIdInput) -> Result<bool, ORPCError> {
    let state = app_state(&ctx)?;
    crate::models::models_abort(input.request_id, state).map_err(ORPCError::internal_server_error)
}

async fn models_delete(ctx: AppRpcCtx, input: KeyInput) -> Result<(), ORPCError> {
    let state = app_state(&ctx)?;
    crate::models::models_delete(input.key, state).map_err(ORPCError::internal_server_error)
}

pub fn build_router() -> Router<AppRpcCtx> {
    router! {
        "runtime" => {
            "getMode" => os::<AppRpcCtx>().handler(runtime_get_mode),
            "setMode" => os::<AppRpcCtx>()
                .input(Identity::<SetModeInput>::new())
                .handler(runtime_set_mode),
        },
        "auth" => {
            "hasOwner" => os::<AppRpcCtx>().handler(auth_has_owner),
            "getOwnerInfo" => os::<AppRpcCtx>().handler(auth_get_owner_info),
            "isLocked" => os::<AppRpcCtx>().handler(auth_is_locked),
            "lock" => os::<AppRpcCtx>().handler(auth_lock),
            "logout" => os::<AppRpcCtx>().handler(auth_logout),
            "dbStatus" => os::<AppRpcCtx>().handler(auth_db_status),
        },
        "settings" => {
            "get" => os::<AppRpcCtx>()
                .input(Identity::<SettingsKeyInput>::new())
                .handler(settings_get),
            "set" => os::<AppRpcCtx>()
                .input(Identity::<SettingsSetInput>::new())
                .handler(settings_set),
            "delete" => os::<AppRpcCtx>()
                .input(Identity::<SettingsKeyInput>::new())
                .handler(settings_delete),
            "export" => os::<AppRpcCtx>()
                .input(Identity::<SettingsExportInput>::new())
                .handler(settings_export),
        },
        "analytics" => {
            "getAuditLogs" => os::<AppRpcCtx>()
                .input(Identity::<AuditLogsInput>::new())
                .handler(analytics_get_audit_logs),
        },
        "collab" => {
            "status" => os::<AppRpcCtx>().handler(collab_status),
            "stop" => os::<AppRpcCtx>().handler(collab_stop),
            "getHostSecret" => os::<AppRpcCtx>().handler(collab_get_host_secret),
            "tlsStatus" => os::<AppRpcCtx>().handler(collab_tls_status),
            "provisionTls" => os::<AppRpcCtx>().handler(collab_provision_tls),
            "exportGuestTrust" => os::<AppRpcCtx>().handler(collab_export_guest_trust),
            "guestPending" => os::<AppRpcCtx>().handler(collab_guest_pending),
            "guestSessions" => os::<AppRpcCtx>().handler(collab_guest_sessions),
            "guestRevoke" => os::<AppRpcCtx>()
                .input(Identity::<SubInput>::new())
                .handler(collab_guest_revoke),
        },
        "telecomSpec" => {
            "load" => os::<AppRpcCtx>().handler(telecom_spec_load),
            "save" => os::<AppRpcCtx>()
                .input(Identity::<RawYamlInput>::new())
                .handler(telecom_spec_save),
            "reset" => os::<AppRpcCtx>()
                .input(Identity::<SpecRevisionInput>::new())
                .handler(telecom_spec_reset),
        },
        "voice" => {
            "status" => os::<AppRpcCtx>().handler(voice_status),
        },
        "sandbox" => {
            "status" => os::<AppRpcCtx>().handler(sandbox_status),
        },
        "pyodide" => {
            "status" => os::<AppRpcCtx>().handler(pyodide_status),
            "version" => os::<AppRpcCtx>().handler(pyodide_version),
            "cancel" => os::<AppRpcCtx>().handler(pyodide_cancel),
        },
        "fs" => {
            "getDataDir" => os::<AppRpcCtx>().handler(fs_get_data_dir),
            "fileExists" => os::<AppRpcCtx>()
                .input(Identity::<FilePathInput>::new())
                .handler(fs_file_exists),
            "deleteFile" => os::<AppRpcCtx>()
                .input(Identity::<FilePathInput>::new())
                .handler(fs_delete_file),
            "listFiles" => os::<AppRpcCtx>()
                .input(Identity::<OptionalDirInput>::new())
                .handler(fs_list_files),
            "listFilesRecursive" => os::<AppRpcCtx>()
                .input(Identity::<DirInput>::new())
                .handler(fs_list_files_recursive),
        },
        "rag" => {
            "search" => os::<AppRpcCtx>()
                .input(Identity::<RagSearchInput>::new())
                .handler(rag_search),
            "deleteDocument" => os::<AppRpcCtx>()
                .input(Identity::<DocIdInput>::new())
                .handler(rag_delete_document),
        },
        "models" => {
            "listPresence" => os::<AppRpcCtx>().handler(models_list_presence),
            "abort" => os::<AppRpcCtx>()
                .input(Identity::<RequestIdInput>::new())
                .handler(models_abort),
            "delete" => os::<AppRpcCtx>()
                .input(Identity::<KeyInput>::new())
                .handler(models_delete),
        },
    }
}
