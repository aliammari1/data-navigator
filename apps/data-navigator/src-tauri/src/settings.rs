use ts_rs::TS;
use crate::state::AppState;
use chrono::Utc;
use rusqlite::{Connection, OptionalExtension, params};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;
use std::path::Path;
use tauri::State;

fn open_settings_db(databases_dir: &Path) -> Result<Connection, String> {
    let conn = Connection::open(databases_dir.join("settings.db")).map_err(|e| e.to_string())?;
    conn.execute_batch(
        "PRAGMA journal_mode = WAL;
         CREATE TABLE IF NOT EXISTS app_setting (
             namespace TEXT NOT NULL,
             key TEXT NOT NULL,
             value TEXT NOT NULL,
             updated_at INTEGER NOT NULL,
             PRIMARY KEY (namespace, key)
         );
         CREATE TABLE IF NOT EXISTS audit_log (
             id INTEGER PRIMARY KEY AUTOINCREMENT,
             user_id TEXT,
             action TEXT NOT NULL,
             category TEXT NOT NULL,
             status TEXT NOT NULL,
             duration_ms INTEGER,
             metadata TEXT,
             created_at INTEGER NOT NULL
         );
         CREATE TABLE IF NOT EXISTS analytics_snapshot_history (
             id INTEGER PRIMARY KEY AUTOINCREMENT,
             table_name TEXT NOT NULL,
             label TEXT NOT NULL,
             file_name TEXT,
             payload TEXT NOT NULL,
             size_bytes INTEGER NOT NULL DEFAULT 0,
             total_transactions INTEGER NOT NULL DEFAULT 0,
             success_rate REAL NOT NULL DEFAULT 0,
             saved_at INTEGER NOT NULL
         );",
    )
    .map_err(|e| e.to_string())?;
    // Backfill columns if table was created by an earlier schema version.
    for ddl in [
        "ALTER TABLE analytics_snapshot_history ADD COLUMN file_name TEXT",
        "ALTER TABLE analytics_snapshot_history ADD COLUMN size_bytes INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE analytics_snapshot_history ADD COLUMN total_transactions INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE analytics_snapshot_history ADD COLUMN success_rate REAL NOT NULL DEFAULT 0",
        "ALTER TABLE analytics_snapshot_history ADD COLUMN saved_at INTEGER NOT NULL DEFAULT 0",
    ] {
        let _ = conn.execute(ddl, []);
    }
    Ok(conn)
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct SettingEntry {
    pub value: Option<Value>,
    pub updated_at: Option<i64>,
}

fn is_pre_auth_readable_setting(namespace: &str, key: &str) -> bool {
    matches!(
        (namespace, key),
        (
            "ui" | "appearance" | "app" | "preferences",
            "theme" | "locale" | "language"
        )
    )
}

fn map_kv(r: &rusqlite::Row<'_>) -> rusqlite::Result<(String, String)> {
    Ok((r.get(0)?, r.get(1)?))
}

fn map_meta(r: &rusqlite::Row<'_>) -> rusqlite::Result<AnalyticsSnapshotMeta> {
    Ok(AnalyticsSnapshotMeta {
        id: r.get(0)?,
        table_name: r.get(1)?,
        label: r.get(2)?,
        file_name: r.get(3)?,
        saved_at: r.get(4)?,
        size_bytes: r.get(5)?,
        total_transactions: r.get(6)?,
        success_rate: r.get(7)?,
    })
}

#[tauri::command]
pub fn settings_get(
    namespace: String,
    key: String,
    state: State<'_, AppState>,
) -> Result<SettingEntry, String> {
    if !is_pre_auth_readable_setting(&namespace, &key) {
        state.ensure_unlocked()?;
    }
    let conn = open_settings_db(&state.databases_dir)?;
    let row: Option<(String, i64)> = conn
        .query_row(
            "SELECT value, updated_at FROM app_setting WHERE namespace = ?1 AND key = ?2",
            params![namespace, key],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()
        .map_err(|e| e.to_string())?;
    match row {
        Some((s, updated_at)) => Ok(SettingEntry {
            value: serde_json::from_str(&s).ok(),
            updated_at: Some(updated_at),
        }),
        None => Ok(SettingEntry {
            value: None,
            updated_at: None,
        }),
    }
}

#[tauri::command]
pub fn settings_set(
    namespace: String,
    key: String,
    value: Value,
    state: State<'_, AppState>,
) -> Result<(), String> {
    state.ensure_unlocked()?;
    let conn = open_settings_db(&state.databases_dir)?;
    let serialized = serde_json::to_string(&value).map_err(|e| e.to_string())?;
    let now = Utc::now().timestamp_millis();
    conn.execute(
        "INSERT INTO app_setting (namespace, key, value, updated_at)
         VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT(namespace, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
        params![namespace, key, serialized, now],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn settings_delete(
    namespace: String,
    key: String,
    state: State<'_, AppState>,
) -> Result<(), String> {
    state.ensure_unlocked()?;
    let conn = open_settings_db(&state.databases_dir)?;
    conn.execute(
        "DELETE FROM app_setting WHERE namespace = ?1 AND key = ?2",
        params![namespace, key],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn settings_export(
    namespace: Option<String>,
    state: State<'_, AppState>,
) -> Result<HashMap<String, Value>, String> {
    state.ensure_unlocked()?;
    let conn = open_settings_db(&state.databases_dir)?;
    let mut out = HashMap::new();
    let mut stmt = if namespace.is_some() {
        conn.prepare("SELECT key, value FROM app_setting WHERE namespace = ?1")
    } else {
        conn.prepare("SELECT namespace || ':' || key, value FROM app_setting")
    }
    .map_err(|e| e.to_string())?;

    let rows = if let Some(ns) = namespace {
        stmt.query_map(params![ns], map_kv)
    } else {
        stmt.query_map([], map_kv)
    }
    .map_err(|e| e.to_string())?;

    for row in rows.flatten() {
        if let Ok(v) = serde_json::from_str(&row.1) {
            out.insert(row.0, v);
        }
    }
    Ok(out)
}

#[derive(Debug, Deserialize, TS)]

#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase")]
pub struct AuditInput {
    pub user_id: Option<String>,
    pub action: String,
    pub category: String,
    pub status: String,
    pub duration_ms: Option<i64>,
    pub metadata: Option<Value>,
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct AuditRecord {
    pub id: i64,
    pub user_id: Option<String>,
    pub action: String,
    pub category: String,
    pub status: String,
    pub duration_ms: Option<i64>,
    pub metadata: Option<Value>,
    pub created_at: i64,
}

#[tauri::command]
pub fn analytics_record_audit(input: AuditInput, state: State<'_, AppState>) -> Result<(), String> {
    state.ensure_unlocked()?;
    let conn = open_settings_db(&state.databases_dir)?;
    let meta = input
        .metadata
        .map(|v| serde_json::to_string(&v))
        .transpose()
        .map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT INTO audit_log (user_id, action, category, status, duration_ms, metadata, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![
            input.user_id,
            input.action,
            input.category,
            input.status,
            input.duration_ms,
            meta,
            Utc::now().timestamp_millis()
        ],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn analytics_get_audit_logs(
    limit: Option<i64>,
    state: State<'_, AppState>,
) -> Result<Vec<AuditRecord>, String> {
    state.ensure_unlocked()?;
    let conn = open_settings_db(&state.databases_dir)?;
    let mut stmt = conn
        .prepare(
            "SELECT id, user_id, action, category, status, duration_ms, metadata, created_at
             FROM audit_log ORDER BY created_at DESC LIMIT ?1",
        )
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(params![limit.unwrap_or(100).clamp(1, 500)], |r| {
            let meta_raw: Option<String> = r.get(6)?;
            Ok(AuditRecord {
                id: r.get(0)?,
                user_id: r.get(1)?,
                action: r.get(2)?,
                category: r.get(3)?,
                status: r.get(4)?,
                duration_ms: r.get(5)?,
                metadata: meta_raw.and_then(|s| serde_json::from_str(&s).ok()),
                created_at: r.get(7)?,
            })
        })
        .map_err(|e| e.to_string())?;
    Ok(rows.filter_map(Result::ok).collect())
}

#[derive(Debug, Deserialize, TS)]

#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase")]
pub struct SaveAnalyticsSnapshotInput {
    pub table_name: String,
    pub label: String,
    pub file_name: Option<String>,
    pub payload: Value,
    pub total_transactions: Option<i64>,
    pub success_rate: Option<f64>,
    pub saved_at: Option<i64>,
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct AnalyticsSnapshotMeta {
    pub id: i64,
    pub table_name: String,
    pub label: String,
    pub file_name: Option<String>,
    pub saved_at: i64,
    pub size_bytes: i64,
    pub total_transactions: i64,
    pub success_rate: f64,
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct AnalyticsSnapshotRow {
    #[serde(flatten)]
    pub meta: AnalyticsSnapshotMeta,
    pub payload: Value,
}

#[tauri::command]
pub fn analytics_snapshots_save(
    input: SaveAnalyticsSnapshotInput,
    state: State<'_, AppState>,
) -> Result<AnalyticsSnapshotMeta, String> {
    state.ensure_unlocked()?;
    let conn = open_settings_db(&state.databases_dir)?;
    let serialized = serde_json::to_string(&input.payload).map_err(|e| e.to_string())?;
    let size_bytes = serialized.len() as i64;
    let saved_at = input
        .saved_at
        .unwrap_or_else(|| Utc::now().timestamp_millis());
    let total_transactions = input.total_transactions.unwrap_or(0);
    let success_rate = input.success_rate.unwrap_or(0.0);

    conn.execute(
        "INSERT INTO analytics_snapshot_history
         (table_name, label, file_name, payload, size_bytes, total_transactions, success_rate, saved_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        params![
            input.table_name,
            input.label,
            input.file_name,
            serialized,
            size_bytes,
            total_transactions,
            success_rate,
            saved_at
        ],
    )
    .map_err(|e| e.to_string())?;
    let id = conn.last_insert_rowid();
    Ok(AnalyticsSnapshotMeta {
        id,
        table_name: input.table_name,
        label: input.label,
        file_name: input.file_name,
        saved_at,
        size_bytes,
        total_transactions,
        success_rate,
    })
}

#[tauri::command]
pub fn analytics_snapshots_list(
    table_name: Option<String>,
    limit: Option<i64>,
    offset: Option<i64>,
    state: State<'_, AppState>,
) -> Result<Vec<AnalyticsSnapshotMeta>, String> {
    state.ensure_unlocked()?;
    let conn = open_settings_db(&state.databases_dir)?;
    let lim = limit.unwrap_or(50).clamp(1, 500);
    let off = offset.unwrap_or(0).max(0);

    if let Some(tbl) = table_name.filter(|s| !s.is_empty()) {
        let mut stmt = conn
            .prepare(
                "SELECT id, table_name, label, file_name, saved_at, size_bytes, total_transactions, success_rate
                 FROM analytics_snapshot_history
                 WHERE table_name = ?1
                 ORDER BY saved_at DESC, id DESC
                 LIMIT ?2 OFFSET ?3",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![tbl, lim, off], map_meta)
            .map_err(|e| e.to_string())?;
        Ok(rows.filter_map(Result::ok).collect())
    } else {
        let mut stmt = conn
            .prepare(
                "SELECT id, table_name, label, file_name, saved_at, size_bytes, total_transactions, success_rate
                 FROM analytics_snapshot_history
                 ORDER BY saved_at DESC, id DESC
                 LIMIT ?1 OFFSET ?2",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![lim, off], map_meta)
            .map_err(|e| e.to_string())?;
        Ok(rows.filter_map(Result::ok).collect())
    }
}

#[tauri::command]
pub fn analytics_snapshots_get(
    id: i64,
    state: State<'_, AppState>,
) -> Result<Option<AnalyticsSnapshotRow>, String> {
    state.ensure_unlocked()?;
    let conn = open_settings_db(&state.databases_dir)?;
    let row = conn
        .query_row(
            "SELECT id, table_name, label, file_name, saved_at, size_bytes, total_transactions, success_rate, payload
             FROM analytics_snapshot_history WHERE id = ?1",
            params![id],
            |r| {
                let payload_raw: String = r.get(8)?;
                Ok(AnalyticsSnapshotRow {
                    meta: AnalyticsSnapshotMeta {
                        id: r.get(0)?,
                        table_name: r.get(1)?,
                        label: r.get(2)?,
                        file_name: r.get(3)?,
                        saved_at: r.get(4)?,
                        size_bytes: r.get(5)?,
                        total_transactions: r.get(6)?,
                        success_rate: r.get(7)?,
                    },
                    payload: serde_json::from_str(&payload_raw).unwrap_or(Value::Null),
                })
            },
        )
        .optional()
        .map_err(|e| e.to_string())?;
    Ok(row)
}

#[tauri::command]
pub fn analytics_snapshots_delete(id: i64, state: State<'_, AppState>) -> Result<(), String> {
    state.ensure_unlocked()?;
    let conn = open_settings_db(&state.databases_dir)?;
    conn.execute(
        "DELETE FROM analytics_snapshot_history WHERE id = ?1",
        params![id],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}
