use crate::operations_metrics::{ResultCompleteness, VerifiedResult, VerifiedResultField};
use crate::state::AppState;
use chrono::Utc;
use rusqlite::{Connection, OptionalExtension, params};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;
use std::path::Path;
use tauri::State;
use ts_rs::TS;
use uuid::Uuid;

pub const CURRENT_CHAT_DB_VERSION: i64 = 4;
pub const MAX_PERSISTED_RESULT_ROWS: usize = 500;
pub const MAX_PERSISTED_ROWS_BYTES: usize = 1024 * 1024; // 1 MiB
pub const MAX_PAGE_SIZE: usize = 500;

fn read_user_version(conn: &Connection) -> Result<i64, String> {
    conn.query_row("PRAGMA user_version", [], |row| row.get(0))
        .map_err(|e| e.to_string())
}

pub(crate) fn ensure_chat_db_writable(conn: &Connection) -> Result<(), String> {
    let version = read_user_version(conn)?;
    if version > CURRENT_CHAT_DB_VERSION {
        return Err(format!(
            "La base de données locale (version {version}) a été créée par une version plus récente de Data Navigator (maximum pris en charge : {CURRENT_CHAT_DB_VERSION}). L'historique existant reste consultable, mais les écritures sont désactivées."
        ));
    }
    Ok(())
}

pub(crate) fn open_chat_db(databases_dir: &Path) -> Result<Connection, String> {
    let conn = Connection::open(databases_dir.join("chat.db")).map_err(|e| e.to_string())?;
    let mut version = read_user_version(&conn)?;

    if version > CURRENT_CHAT_DB_VERSION {
        // Downgrade guard: keep legacy chat history readable, prevent any schema/data mutation.
        conn.execute_batch(
            "PRAGMA foreign_keys = ON;
             PRAGMA query_only = ON;",
        )
        .map_err(|e| e.to_string())?;
        return Ok(conn);
    }

    conn.execute_batch(
        "PRAGMA journal_mode = WAL;
         PRAGMA foreign_keys = ON;",
    )
    .map_err(|e| e.to_string())?;

    if version < 1 {
        conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS chat_conversation (
                 id TEXT PRIMARY KEY NOT NULL,
                 title TEXT NOT NULL,
                 model TEXT,
                 pinned INTEGER NOT NULL DEFAULT 0,
                 created_at INTEGER NOT NULL,
                 updated_at INTEGER NOT NULL
             );
             CREATE TABLE IF NOT EXISTS chat_message (
                 id TEXT PRIMARY KEY NOT NULL,
                 conversation_id TEXT NOT NULL REFERENCES chat_conversation(id) ON DELETE CASCADE,
                 role TEXT NOT NULL,
                 content TEXT NOT NULL,
                 created_at INTEGER NOT NULL
             );",
        )
        .map_err(|e| e.to_string())?;
        ensure_parts_column(&conn)?;
        ensure_dataset_id_column(&conn)?;
        run_atomic_migration(&conn, "PRAGMA user_version = 1;")?;
        version = 1;
    }

    if version < 2 {
        run_atomic_migration(
            &conn,
            "CREATE TABLE IF NOT EXISTS analysis_result (
                 id TEXT PRIMARY KEY NOT NULL,
                 source_kind TEXT NOT NULL,
                 metric_id TEXT,
                 metric_variant TEXT,
                 definition_fingerprint TEXT,
                 dimension_id TEXT,
                 scope_hash TEXT NOT NULL,
                 scope_json TEXT NOT NULL,
                 fields_json TEXT NOT NULL,
                 rows_json TEXT NOT NULL,
                 row_count_total INTEGER NOT NULL,
                 truncated INTEGER NOT NULL DEFAULT 0,
                 completeness_json TEXT NOT NULL,
                 query_text TEXT NOT NULL,
                 created_at INTEGER NOT NULL
             );
             CREATE INDEX IF NOT EXISTS idx_analysis_result_reuse
                 ON analysis_result (definition_fingerprint, dimension_id, scope_hash);
             CREATE TABLE IF NOT EXISTS analysis_result_ref (
                 result_id TEXT NOT NULL REFERENCES analysis_result(id) ON DELETE RESTRICT,
                 owner_kind TEXT NOT NULL,
                 owner_id TEXT NOT NULL,
                 PRIMARY KEY (result_id, owner_kind, owner_id)
             );
             CREATE INDEX IF NOT EXISTS idx_analysis_result_ref_owner
                 ON analysis_result_ref (owner_kind, owner_id);
             PRAGMA user_version = 2;",
        )?;
        version = 2;
    }

    if version < 3 {
        run_atomic_migration(
            &conn,
            "CREATE TABLE IF NOT EXISTS conversation_scope (
                 conversation_id TEXT PRIMARY KEY NOT NULL,
                 revision INTEGER NOT NULL,
                 scope_json TEXT NOT NULL,
                 updated_at INTEGER NOT NULL
             );
             CREATE TABLE IF NOT EXISTS turn_scope (
                 conversation_id TEXT NOT NULL,
                 turn_id TEXT NOT NULL,
                 revision INTEGER NOT NULL,
                 scope_json TEXT NOT NULL,
                 created_at INTEGER NOT NULL,
                 PRIMARY KEY (conversation_id, turn_id)
             );
             CREATE INDEX IF NOT EXISTS idx_turn_scope_conversation
                 ON turn_scope (conversation_id);
             PRAGMA user_version = 3;",
        )?;
        version = 3;
    }

    if version < 4 {
        run_atomic_migration(
            &conn,
            "CREATE TABLE IF NOT EXISTS investigation (
                 id TEXT PRIMARY KEY NOT NULL,
                 conversation_id TEXT NOT NULL,
                 objective_fr TEXT NOT NULL,
                 scope_json TEXT NOT NULL,
                 status TEXT NOT NULL,
                 created_at INTEGER NOT NULL,
                 updated_at INTEGER NOT NULL
             );
             CREATE INDEX IF NOT EXISTS idx_investigation_conversation
                 ON investigation (conversation_id);
             CREATE TABLE IF NOT EXISTS finding (
                 id TEXT PRIMARY KEY NOT NULL,
                 investigation_id TEXT NOT NULL,
                 kind TEXT NOT NULL,
                 statement_fr TEXT NOT NULL,
                 status TEXT NOT NULL,
                 evidence_json TEXT NOT NULL,
                 next_check_fr TEXT,
                 created_at INTEGER NOT NULL
             );
             CREATE INDEX IF NOT EXISTS idx_finding_investigation
                 ON finding (investigation_id);
             CREATE TABLE IF NOT EXISTS finding_event (
                 id TEXT PRIMARY KEY NOT NULL,
                 finding_id TEXT NOT NULL,
                 from_status TEXT NOT NULL,
                 to_status TEXT NOT NULL,
                 reason_fr TEXT,
                 evidence_json TEXT NOT NULL,
                 created_at INTEGER NOT NULL
             );
             CREATE INDEX IF NOT EXISTS idx_finding_event_finding
                 ON finding_event (finding_id);
             CREATE TABLE IF NOT EXISTS operations_brief (
                 id TEXT PRIMARY KEY NOT NULL,
                 conversation_id TEXT,
                 title_fr TEXT NOT NULL,
                 revision INTEGER NOT NULL,
                 content_json TEXT NOT NULL,
                 pending_proposal_json TEXT,
                 created_at INTEGER NOT NULL,
                 updated_at INTEGER NOT NULL
             );
             CREATE TABLE IF NOT EXISTS brief_action (
                 id TEXT PRIMARY KEY NOT NULL,
                 brief_id TEXT NOT NULL,
                 text_fr TEXT NOT NULL,
                 owner_label TEXT,
                 status TEXT NOT NULL,
                 revision INTEGER NOT NULL,
                 updated_at INTEGER NOT NULL
             );
             CREATE INDEX IF NOT EXISTS idx_brief_action_brief
                 ON brief_action (brief_id);
             CREATE TABLE IF NOT EXISTS source_family (
                 id TEXT PRIMARY KEY NOT NULL,
                 label_fr TEXT NOT NULL,
                 schema_fingerprint TEXT NOT NULL,
                 created_at INTEGER NOT NULL
             );
             CREATE TABLE IF NOT EXISTS source_family_binding (
                 dataset_id TEXT NOT NULL,
                 generation TEXT NOT NULL,
                 source_family_id TEXT NOT NULL,
                 compatible INTEGER NOT NULL,
                 bound_at INTEGER NOT NULL,
                 PRIMARY KEY (dataset_id, generation)
             );
             CREATE TABLE IF NOT EXISTS saved_analysis (
                 id TEXT PRIMARY KEY NOT NULL,
                 title_fr TEXT NOT NULL,
                 source_family_id TEXT NOT NULL,
                 period_rule TEXT NOT NULL,
                 result_ids_json TEXT NOT NULL,
                 refresh_enabled INTEGER NOT NULL,
                 created_at INTEGER NOT NULL,
                 updated_at INTEGER NOT NULL
             );
             CREATE TABLE IF NOT EXISTS refresh_run (
                 id TEXT PRIMARY KEY NOT NULL,
                 saved_analysis_id TEXT NOT NULL,
                 target_dataset_id TEXT NOT NULL,
                 target_generation TEXT NOT NULL,
                 status TEXT NOT NULL,
                 diff_json TEXT,
                 new_result_ids_json TEXT NOT NULL,
                 created_at INTEGER NOT NULL,
                 updated_at INTEGER NOT NULL,
                 UNIQUE (saved_analysis_id, target_generation)
             );
             CREATE INDEX IF NOT EXISTS idx_refresh_run_saved_analysis
                 ON refresh_run (saved_analysis_id);
             PRAGMA user_version = 4;",
        )?;
    }

    Ok(conn)
}

fn run_atomic_migration(conn: &Connection, sql_body: &str) -> Result<(), String> {
    conn.execute_batch("BEGIN IMMEDIATE;")
        .map_err(|e| e.to_string())?;
    if let Err(err) = conn.execute_batch(sql_body) {
        let _ = conn.execute_batch("ROLLBACK;");
        return Err(err.to_string());
    }
    conn.execute_batch("COMMIT;").map_err(|e| e.to_string())
}

fn ensure_parts_column(conn: &Connection) -> Result<(), String> {
    let has_parts = || {
        conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM pragma_table_info('chat_message') WHERE name = 'parts')",
            [],
            |row| row.get(0),
        )
        .map_err(|e| e.to_string())
    };
    if !has_parts()? {
        if let Err(error) = conn.execute("ALTER TABLE chat_message ADD COLUMN parts TEXT", []) {
            if !has_parts()? {
                return Err(error.to_string());
            }
        }
    }
    Ok(())
}

fn ensure_dataset_id_column(conn: &Connection) -> Result<(), String> {
    let has_dataset_id = || {
        conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM pragma_table_info('chat_conversation') WHERE name = 'dataset_id')",
            [],
            |row| row.get(0),
        )
        .map_err(|e| e.to_string())
    };
    if !has_dataset_id()? {
        if let Err(error) = conn.execute(
            "ALTER TABLE chat_conversation ADD COLUMN dataset_id TEXT",
            [],
        ) {
            if !has_dataset_id()? {
                return Err(error.to_string());
            }
        }
    }
    Ok(())
}

fn canonicalize_json(value: &Value) -> Value {
    match value {
        Value::Object(map) => {
            let mut sorted = BTreeMap::new();
            for (k, v) in map {
                sorted.insert(k.clone(), canonicalize_json(v));
            }
            let mut out = Map::new();
            for (k, v) in sorted {
                out.insert(k, v);
            }
            Value::Object(out)
        }
        Value::Array(items) => Value::Array(items.iter().map(canonicalize_json).collect()),
        other => other.clone(),
    }
}

pub(crate) fn canonical_scope_hash(scope: &Value) -> String {
    let canonical = canonicalize_json(scope);
    let serialized = serde_json::to_string(&canonical).unwrap_or_default();
    let mut hasher = Sha256::new();
    hasher.update(serialized.as_bytes());
    hex::encode(hasher.finalize())
}

#[derive(Debug, Clone)]
pub struct InsertAnalysisResultInput {
    pub source_kind: String,
    pub metric_id: Option<String>,
    pub metric_variant: Option<String>,
    pub definition_fingerprint: Option<String>,
    pub dimension_id: Option<String>,
    pub scope: Value,
    pub fields: Vec<VerifiedResultField>,
    pub rows: Vec<Map<String, Value>>,
    pub row_count_total: usize,
    pub completeness: ResultCompleteness,
    pub query_text: String,
}

fn row_to_verified_result(row: &rusqlite::Row<'_>) -> rusqlite::Result<VerifiedResult> {
    let scope_json: String = row.get(6)?;
    let fields_json: String = row.get(7)?;
    let rows_json: String = row.get(8)?;
    let completeness_json: String = row.get(11)?;

    Ok(VerifiedResult {
        v: 1,
        id: row.get(0)?,
        source_kind: row.get(1)?,
        metric_id: row.get(2)?,
        metric_variant: row.get(3)?,
        definition_fingerprint: row.get(4)?,
        dimension_id: row.get(5)?,
        scope: serde_json::from_str(&scope_json).unwrap_or(Value::Null),
        fields: serde_json::from_str(&fields_json).unwrap_or_default(),
        rows: serde_json::from_str(&rows_json).unwrap_or_default(),
        row_count_total: row.get::<_, i64>(9)?.max(0) as usize,
        truncated: row.get::<_, i64>(10)? != 0,
        completeness: serde_json::from_str(&completeness_json).unwrap_or_default(),
        query_text: row.get(12)?,
        created_at: row.get(13)?,
    })
}

pub(crate) fn find_reusable_analysis_result(
    conn: &Connection,
    definition_fingerprint: &str,
    dimension_id: Option<&str>,
    scope: &Value,
) -> Result<Option<VerifiedResult>, String> {
    if definition_fingerprint.trim().is_empty() {
        return Ok(None);
    }
    let scope_hash = canonical_scope_hash(scope);
    conn.query_row(
        "SELECT id, source_kind, metric_id, metric_variant, definition_fingerprint, dimension_id,
                scope_json, fields_json, rows_json, row_count_total, truncated, completeness_json,
                query_text, created_at
         FROM analysis_result
         WHERE definition_fingerprint = ?1 AND dimension_id IS ?2 AND scope_hash = ?3
         ORDER BY created_at DESC
         LIMIT 1",
        params![definition_fingerprint, dimension_id, scope_hash],
        row_to_verified_result,
    )
    .optional()
    .map_err(|e| e.to_string())
}

/// Rows kept for persistence, their JSON encoding, the total row count, and whether rows were dropped.
type PersistedRows = (Vec<Map<String, Value>>, String, usize, bool);

fn truncate_rows_for_persistence(
    mut rows: Vec<Map<String, Value>>,
    row_count_total: usize,
) -> Result<PersistedRows, String> {
    let total = row_count_total.max(rows.len());
    if rows.len() > MAX_PERSISTED_RESULT_ROWS {
        rows.truncate(MAX_PERSISTED_RESULT_ROWS);
    }
    let mut rows_json = serde_json::to_string(&rows).map_err(|e| e.to_string())?;
    if rows_json.len() > MAX_PERSISTED_ROWS_BYTES {
        // Binary search for the largest prefix whose JSON serialization fits within 1 MiB.
        let mut lo = 0usize;
        let mut hi = rows.len();
        while lo < hi {
            let mid = (lo + hi).div_ceil(2);
            let candidate = serde_json::to_string(&rows[..mid]).map_err(|e| e.to_string())?;
            if candidate.len() <= MAX_PERSISTED_ROWS_BYTES {
                lo = mid;
            } else {
                hi = mid - 1;
            }
        }
        rows.truncate(lo);
        rows_json = serde_json::to_string(&rows).map_err(|e| e.to_string())?;
    }
    let truncated = rows.len() < total;
    Ok((rows, rows_json, total, truncated))
}

pub fn insert_or_reuse_analysis_result(
    conn: &Connection,
    input: InsertAnalysisResultInput,
) -> Result<VerifiedResult, String> {
    ensure_chat_db_writable(conn)?;
    let scope_hash = canonical_scope_hash(&input.scope);

    if let Some(fp) = input
        .definition_fingerprint
        .as_deref()
        .filter(|s| !s.trim().is_empty())
    {
        if let Some(existing) =
            find_reusable_analysis_result(conn, fp, input.dimension_id.as_deref(), &input.scope)?
        {
            return Ok(existing);
        }
    }

    let (kept_rows, rows_json, row_count_total, truncated) =
        truncate_rows_for_persistence(input.rows, input.row_count_total)?;
    let scope_json = serde_json::to_string(&input.scope).map_err(|e| e.to_string())?;
    let fields_json = serde_json::to_string(&input.fields).map_err(|e| e.to_string())?;
    let completeness_json =
        serde_json::to_string(&input.completeness).map_err(|e| e.to_string())?;

    let id = format!("r_{}", Uuid::new_v4().simple());
    let created_at = Utc::now().timestamp_millis();

    conn.execute_batch("BEGIN IMMEDIATE;")
        .map_err(|e| e.to_string())?;
    let insert_res = conn.execute(
        "INSERT INTO analysis_result (
             id, source_kind, metric_id, metric_variant, definition_fingerprint, dimension_id,
             scope_hash, scope_json, fields_json, rows_json, row_count_total, truncated,
             completeness_json, query_text, created_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)",
        params![
            id,
            input.source_kind,
            input.metric_id,
            input.metric_variant,
            input.definition_fingerprint,
            input.dimension_id,
            scope_hash,
            scope_json,
            fields_json,
            rows_json,
            row_count_total as i64,
            i64::from(truncated),
            completeness_json,
            input.query_text,
            created_at,
        ],
    );
    match insert_res {
        Ok(_) => conn.execute_batch("COMMIT;").map_err(|e| e.to_string())?,
        Err(err) => {
            let _ = conn.execute_batch("ROLLBACK;");
            return Err(err.to_string());
        }
    }

    Ok(VerifiedResult {
        v: 1,
        id,
        source_kind: input.source_kind,
        metric_id: input.metric_id,
        metric_variant: input.metric_variant,
        definition_fingerprint: input.definition_fingerprint,
        dimension_id: input.dimension_id,
        scope: input.scope,
        fields: input.fields,
        rows: kept_rows,
        row_count_total,
        truncated,
        completeness: input.completeness,
        query_text: input.query_text,
        created_at,
    })
}

pub fn add_result_ref(
    conn: &Connection,
    result_id: &str,
    owner_kind: &str,
    owner_id: &str,
) -> Result<(), String> {
    ensure_chat_db_writable(conn)?;
    if !matches!(
        owner_kind,
        "message" | "pin" | "brief" | "finding" | "refresh-run"
    ) {
        return Err(format!(
            "Type de référence de résultat invalide : {owner_kind}"
        ));
    }
    conn.execute(
        "INSERT OR IGNORE INTO analysis_result_ref (result_id, owner_kind, owner_id)
         VALUES (?1, ?2, ?3)",
        params![result_id, owner_kind, owner_id],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn remove_result_ref_with_gc(
    conn: &Connection,
    result_id: &str,
    owner_kind: &str,
    owner_id: &str,
) -> Result<(), String> {
    ensure_chat_db_writable(conn)?;
    if !matches!(
        owner_kind,
        "message" | "pin" | "brief" | "finding" | "refresh-run"
    ) {
        return Err(format!(
            "Type de référence de résultat invalide : {owner_kind}"
        ));
    }
    conn.execute_batch("BEGIN IMMEDIATE;")
        .map_err(|e| e.to_string())?;
    let tx_res = (|| -> Result<(), String> {
        conn.execute(
            "DELETE FROM analysis_result_ref
             WHERE result_id = ?1 AND owner_kind = ?2 AND owner_id = ?3",
            params![result_id, owner_kind, owner_id],
        )
        .map_err(|e| e.to_string())?;
        conn.execute(
            "DELETE FROM analysis_result
             WHERE id = ?1
               AND NOT EXISTS (
                   SELECT 1 FROM analysis_result_ref r WHERE r.result_id = analysis_result.id
               )",
            params![result_id],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    })();
    match tx_res {
        Ok(()) => conn.execute_batch("COMMIT;").map_err(|e| e.to_string()),
        Err(err) => {
            let _ = conn.execute_batch("ROLLBACK;");
            Err(err)
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct AnalysisResultRefInput {
    pub result_id: String,
    pub owner_kind: String,
    pub owner_id: String,
}

#[tauri::command]
pub fn analysis_result_ref_add(
    input: AnalysisResultRefInput,
    state: State<'_, AppState>,
) -> Result<(), String> {
    state.ensure_unlocked()?;
    let conn = open_chat_db(&state.databases_dir)?;
    add_result_ref(&conn, &input.result_id, &input.owner_kind, &input.owner_id)
}

#[tauri::command]
pub fn analysis_result_ref_remove(
    input: AnalysisResultRefInput,
    state: State<'_, AppState>,
) -> Result<(), String> {
    state.ensure_unlocked()?;
    let conn = open_chat_db(&state.databases_dir)?;
    remove_result_ref_with_gc(&conn, &input.result_id, &input.owner_kind, &input.owner_id)
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct ChatScopeGetInput {
    pub conversation_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct ChatScopeSetInput {
    pub conversation_id: String,
    pub expected_revision: i64,
    pub scope: Value,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct ChatScopeResponse {
    pub revision: i64,
    pub scope: Option<Value>,
    pub status: String,
}

fn evaluate_scope_status(
    scope: Option<&Value>,
    duckdb: Option<&crate::duckdb_engine::DuckDbManager>,
) -> String {
    let Some(scope_val) = scope else {
        return "unavailable".to_string();
    };
    if scope_val.is_null() {
        return "unavailable".to_string();
    }
    let Some(db) = duckdb else {
        return "active".to_string();
    };
    let Some(dataset_id) = scope_val
        .get("datasetId")
        .and_then(Value::as_str)
        .filter(|s| !s.trim().is_empty())
    else {
        return "active".to_string();
    };
    let Some(live_gen) = db.get_dataset_generation(dataset_id) else {
        return "unavailable".to_string();
    };
    if let Some(expected_gen) = scope_val
        .get("datasetGeneration")
        .and_then(Value::as_str)
        .filter(|s| !s.trim().is_empty())
    {
        if live_gen != expected_gen {
            return "unavailable".to_string();
        }
    }
    "active".to_string()
}

pub(crate) fn get_conversation_scope_from_conn(
    conn: &Connection,
    conversation_id: &str,
    duckdb: Option<&crate::duckdb_engine::DuckDbManager>,
) -> Result<ChatScopeResponse, String> {
    if conversation_id.trim().is_empty() {
        return Err("Identifiant de conversation manquant.".into());
    }
    let row: Option<(i64, String)> = conn
        .query_row(
            "SELECT revision, scope_json FROM conversation_scope WHERE conversation_id = ?1",
            params![conversation_id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()
        .map_err(|e| e.to_string())?;

    match row {
        Some((revision, scope_json)) => {
            let parsed: Value = serde_json::from_str(&scope_json).unwrap_or(Value::Null);
            let scope = if parsed.is_null() { None } else { Some(parsed) };
            let status = evaluate_scope_status(scope.as_ref(), duckdb);
            Ok(ChatScopeResponse {
                revision,
                scope,
                status,
            })
        }
        None => Ok(ChatScopeResponse {
            revision: 0,
            scope: None,
            status: "unavailable".to_string(),
        }),
    }
}

pub(crate) fn set_conversation_scope_in_conn(
    conn: &Connection,
    input: &ChatScopeSetInput,
    duckdb: Option<&crate::duckdb_engine::DuckDbManager>,
) -> Result<ChatScopeResponse, String> {
    ensure_chat_db_writable(conn)?;
    if input.conversation_id.trim().is_empty() {
        return Err("Identifiant de conversation manquant.".into());
    }
    if input.expected_revision < 0 {
        return Err("Révision attendue invalide.".into());
    }
    let scope_json = serde_json::to_string(&input.scope).map_err(|e| e.to_string())?;
    let now = Utc::now().timestamp_millis();

    conn.execute_batch("BEGIN IMMEDIATE;")
        .map_err(|e| e.to_string())?;
    let tx_res = (|| -> Result<i64, String> {
        let current_revision: Option<i64> = conn
            .query_row(
                "SELECT revision FROM conversation_scope WHERE conversation_id = ?1",
                params![input.conversation_id],
                |r| r.get(0),
            )
            .optional()
            .map_err(|e| e.to_string())?;

        let existing = current_revision.unwrap_or(0);
        if existing != input.expected_revision {
            return Err(format!(
                "Conflit de révision (revision-conflict) : révision attendue {}, révision actuelle {}.",
                input.expected_revision, existing
            ));
        }

        let next_revision = existing + 1;
        if current_revision.is_some() {
            conn.execute(
                "UPDATE conversation_scope
                 SET revision = ?1, scope_json = ?2, updated_at = ?3
                 WHERE conversation_id = ?4",
                params![next_revision, scope_json, now, input.conversation_id],
            )
            .map_err(|e| e.to_string())?;
        } else {
            conn.execute(
                "INSERT INTO conversation_scope (conversation_id, revision, scope_json, updated_at)
                 VALUES (?1, ?2, ?3, ?4)",
                params![input.conversation_id, next_revision, scope_json, now],
            )
            .map_err(|e| e.to_string())?;
        }
        Ok(next_revision)
    })();

    let next_revision = match tx_res {
        Ok(rev) => {
            conn.execute_batch("COMMIT;").map_err(|e| e.to_string())?;
            rev
        }
        Err(err) => {
            let _ = conn.execute_batch("ROLLBACK;");
            return Err(err);
        }
    };

    let scope_opt = if input.scope.is_null() {
        None
    } else {
        Some(input.scope.clone())
    };
    let status = evaluate_scope_status(scope_opt.as_ref(), duckdb);
    Ok(ChatScopeResponse {
        revision: next_revision,
        scope: scope_opt,
        status,
    })
}

pub(crate) fn save_turn_scope(
    conn: &Connection,
    conversation_id: &str,
    turn_id: &str,
    revision: i64,
    scope: &Value,
) -> Result<(), String> {
    ensure_chat_db_writable(conn)?;
    let scope_json = serde_json::to_string(scope).map_err(|e| e.to_string())?;
    let now = Utc::now().timestamp_millis();
    conn.execute(
        "INSERT OR REPLACE INTO turn_scope (conversation_id, turn_id, revision, scope_json, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        params![conversation_id, turn_id, revision, scope_json, now],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn chat_scope_get(
    input: ChatScopeGetInput,
    state: State<'_, AppState>,
) -> Result<ChatScopeResponse, String> {
    state.ensure_unlocked()?;
    let conn = open_chat_db(&state.databases_dir)?;
    let duckdb = state
        .duckdb()?
        .lock()
        .map_err(|_| "DuckDB lock poisoned".to_string())?;
    get_conversation_scope_from_conn(&conn, &input.conversation_id, Some(&duckdb))
}

#[tauri::command]
pub fn chat_scope_set(
    input: ChatScopeSetInput,
    state: State<'_, AppState>,
) -> Result<ChatScopeResponse, String> {
    state.ensure_unlocked()?;
    let conn = open_chat_db(&state.databases_dir)?;
    let duckdb = state
        .duckdb()?
        .lock()
        .map_err(|_| "DuckDB lock poisoned".to_string())?;
    set_conversation_scope_in_conn(&conn, &input, Some(&duckdb))
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct AnalysisResultPage {
    pub offset: usize,
    pub size: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct AnalysisResultGetInput {
    pub result_id: String,
    #[serde(default)]
    pub page: Option<AnalysisResultPage>,
}

pub(crate) fn get_analysis_result_from_conn(
    conn: &Connection,
    input: &AnalysisResultGetInput,
) -> Result<VerifiedResult, String> {
    if let Some(ref page) = input.page {
        if page.size > MAX_PAGE_SIZE {
            return Err(format!(
                "La taille de page demandée ({}) dépasse le maximum autorisé ({MAX_PAGE_SIZE}).",
                page.size
            ));
        }
    }

    let mut result = conn
        .query_row(
            "SELECT id, source_kind, metric_id, metric_variant, definition_fingerprint, dimension_id,
                    scope_json, fields_json, rows_json, row_count_total, truncated, completeness_json,
                    query_text, created_at
             FROM analysis_result
             WHERE id = ?1",
            params![input.result_id],
            row_to_verified_result,
        )
        .optional()
        .map_err(|e| e.to_string())?
        .ok_or_else(|| format!("Résultat vérifié introuvable : {}.", input.result_id))?;

    if let Some(ref page) = input.page {
        let start = page.offset.min(result.rows.len());
        let end = start.saturating_add(page.size).min(result.rows.len());
        result.rows = result.rows[start..end].to_vec();
    }

    Ok(result)
}

#[tauri::command]
pub fn analysis_result_get(
    input: AnalysisResultGetInput,
    state: State<'_, AppState>,
) -> Result<VerifiedResult, String> {
    state.ensure_unlocked()?;
    let conn = open_chat_db(&state.databases_dir)?;
    get_analysis_result_from_conn(&conn, &input)
}

pub(crate) fn delete_conversation_with_gc(
    conn: &Connection,
    conversation_id: &str,
) -> Result<(), String> {
    ensure_chat_db_writable(conn)?;
    conn.execute_batch("BEGIN IMMEDIATE;")
        .map_err(|e| e.to_string())?;
    let tx_res = (|| -> Result<(), String> {
        conn.execute(
            "DELETE FROM analysis_result_ref
             WHERE owner_kind = 'message'
               AND (owner_id IN (SELECT id FROM chat_message WHERE conversation_id = ?1)
                    OR owner_id = ?1)",
            params![conversation_id],
        )
        .map_err(|e| e.to_string())?;
        conn.execute(
            "DELETE FROM conversation_scope WHERE conversation_id = ?1",
            params![conversation_id],
        )
        .map_err(|e| e.to_string())?;
        conn.execute(
            "DELETE FROM turn_scope WHERE conversation_id = ?1",
            params![conversation_id],
        )
        .map_err(|e| e.to_string())?;
        // Detach originating conversation from operations briefs without deleting briefs
        // or their independent 'brief' analysis_result_ref rows.
        conn.execute(
            "UPDATE operations_brief SET conversation_id = NULL WHERE conversation_id = ?1",
            params![conversation_id],
        )
        .map_err(|e| e.to_string())?;
        conn.execute(
            "DELETE FROM chat_conversation WHERE id = ?1",
            params![conversation_id],
        )
        .map_err(|e| e.to_string())?;
        conn.execute(
            "DELETE FROM analysis_result
             WHERE NOT EXISTS (
                 SELECT 1 FROM analysis_result_ref r WHERE r.result_id = analysis_result.id
             )",
            [],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    })();
    match tx_res {
        Ok(()) => conn.execute_batch("COMMIT;").map_err(|e| e.to_string()),
        Err(err) => {
            let _ = conn.execute_batch("ROLLBACK;");
            Err(err)
        }
    }
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct ChatConversation {
    pub id: String,
    pub title: String,
    pub dataset_id: Option<String>,
    pub model: Option<String>,
    pub pinned: bool,
    pub message_count: i64,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct ChatMessage {
    pub id: String,
    pub conversation_id: String,
    pub role: String,
    pub content: String,
    pub parts: Option<serde_json::Value>,
    pub created_at: i64,
}

#[tauri::command]
pub fn chat_history_create(
    id: Option<String>,
    title: Option<String>,
    dataset_id: Option<String>,
    model: Option<String>,
    state: State<'_, AppState>,
) -> Result<ChatConversation, String> {
    state.ensure_unlocked()?;
    let conn = open_chat_db(&state.databases_dir)?;
    ensure_chat_db_writable(&conn)?;
    let id = id
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| Uuid::new_v4().to_string());
    let now = Utc::now().timestamp_millis();
    let title = title.unwrap_or_else(|| "Nouvelle conversation".to_string());
    conn.execute(
        "INSERT OR REPLACE INTO chat_conversation (id, title, dataset_id, model, pinned, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, 0, ?5, ?5)",
        params![id, title, dataset_id, model, now],
    )
    .map_err(|e| e.to_string())?;
    Ok(ChatConversation {
        id,
        title,
        dataset_id,
        model,
        pinned: false,
        message_count: 0,
        created_at: now,
        updated_at: now,
    })
}

#[tauri::command]
pub fn chat_history_list(
    limit: Option<i64>,
    search: Option<String>,
    state: State<'_, AppState>,
) -> Result<Vec<ChatConversation>, String> {
    state.ensure_unlocked()?;
    let conn = open_chat_db(&state.databases_dir)?;
    let needle = search
        .filter(|s| !s.trim().is_empty())
        .map(|s| escape_like(s.trim()));
    let mut stmt = conn
        .prepare(
            "SELECT c.id, c.title, c.dataset_id, c.model, c.pinned,
                    (SELECT COUNT(*) FROM chat_message m WHERE m.conversation_id = c.id) AS message_count,
                    c.created_at, c.updated_at
             FROM chat_conversation c
             WHERE (?2 IS NULL OR c.title LIKE '%'||?2||'%' ESCAPE '\\'
                OR EXISTS (SELECT 1 FROM chat_message m WHERE m.conversation_id = c.id
                           AND m.content LIKE '%'||?2||'%' ESCAPE '\\'))
             ORDER BY c.pinned DESC, c.updated_at DESC LIMIT ?1",
        )
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(params![limit.unwrap_or(100).clamp(1, 500), needle], |r| {
            Ok(ChatConversation {
                id: r.get(0)?,
                title: r.get(1)?,
                dataset_id: r.get(2)?,
                model: r.get(3)?,
                pinned: r.get::<_, i64>(4)? != 0,
                message_count: r.get(5)?,
                created_at: r.get(6)?,
                updated_at: r.get(7)?,
            })
        })
        .map_err(|e| e.to_string())?;
    Ok(rows.filter_map(Result::ok).collect())
}

#[tauri::command]
pub fn chat_history_rename(
    id: String,
    title: String,
    state: State<'_, AppState>,
) -> Result<(), String> {
    state.ensure_unlocked()?;
    let conn = open_chat_db(&state.databases_dir)?;
    ensure_chat_db_writable(&conn)?;
    conn.execute(
        "UPDATE chat_conversation SET title = ?1, updated_at = ?2 WHERE id = ?3",
        params![title, Utc::now().timestamp_millis(), id],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn chat_history_pin(
    id: String,
    pinned: bool,
    state: State<'_, AppState>,
) -> Result<(), String> {
    state.ensure_unlocked()?;
    let conn = open_chat_db(&state.databases_dir)?;
    ensure_chat_db_writable(&conn)?;
    conn.execute(
        "UPDATE chat_conversation SET pinned = ?1 WHERE id = ?2",
        params![i32::from(pinned), id],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn chat_history_set_model(
    id: String,
    model: Option<String>,
    state: State<'_, AppState>,
) -> Result<(), String> {
    state.ensure_unlocked()?;
    let conn = open_chat_db(&state.databases_dir)?;
    ensure_chat_db_writable(&conn)?;
    conn.execute(
        "UPDATE chat_conversation SET model = ?1 WHERE id = ?2",
        params![model, id],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn chat_history_delete(id: String, state: State<'_, AppState>) -> Result<(), String> {
    state.ensure_unlocked()?;
    let conn = open_chat_db(&state.databases_dir)?;
    delete_conversation_with_gc(&conn, &id)
}

#[tauri::command]
pub fn chat_history_append_message(
    conversation_id: String,
    role: String,
    content: String,
    parts: Option<serde_json::Value>,
    state: State<'_, AppState>,
) -> Result<ChatMessage, String> {
    state.ensure_unlocked()?;
    let conn = open_chat_db(&state.databases_dir)?;
    ensure_chat_db_writable(&conn)?;
    let id = Uuid::new_v4().to_string();
    let now = Utc::now().timestamp_millis();
    conn.execute(
        "INSERT INTO chat_message (id, conversation_id, role, content, created_at, parts)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![
            id,
            conversation_id,
            role,
            content,
            now,
            parts.as_ref().map(serde_json::Value::to_string)
        ],
    )
    .map_err(|e| e.to_string())?;
    let _ = conn.execute(
        "UPDATE chat_conversation SET updated_at = ?1 WHERE id = ?2",
        params![now, conversation_id],
    );
    Ok(ChatMessage {
        id,
        conversation_id,
        role,
        content,
        parts,
        created_at: now,
    })
}

#[tauri::command]
pub fn chat_history_messages(
    conversation_id: String,
    state: State<'_, AppState>,
) -> Result<Vec<ChatMessage>, String> {
    state.ensure_unlocked()?;
    let conn = open_chat_db(&state.databases_dir)?;
    let mut stmt = conn
        .prepare(
            "SELECT id, conversation_id, role, content, created_at, parts
             FROM chat_message WHERE conversation_id = ?1 ORDER BY created_at ASC, rowid ASC",
        )
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(params![conversation_id], |r| {
            Ok(ChatMessage {
                id: r.get(0)?,
                conversation_id: r.get(1)?,
                role: r.get(2)?,
                content: r.get(3)?,
                created_at: r.get(4)?,
                parts: r
                    .get::<_, Option<String>>(5)?
                    .and_then(|json| serde_json::from_str(&json).ok()),
            })
        })
        .map_err(|e| e.to_string())?;
    Ok(rows.filter_map(Result::ok).collect())
}

/// Escape LIKE pattern metacharacters so user search text matches literally
/// (pairs with `ESCAPE '\'` in the queries below).
fn escape_like(value: &str) -> String {
    value
        .replace('\\', "\\\\")
        .replace('%', "\\%")
        .replace('_', "\\_")
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct ChatSearchHit {
    pub message_id: String,
    pub conversation_id: String,
    pub role: String,
    pub snippet: String,
    pub source: String,
}

#[tauri::command]
pub fn chat_history_search(
    query: String,
    limit: Option<i64>,
    conversation_id: Option<String>,
    state: State<'_, AppState>,
) -> Result<Vec<ChatSearchHit>, String> {
    state.ensure_unlocked()?;
    let needle = query.trim();
    if needle.is_empty() {
        return Ok(Vec::new());
    }
    let pattern = format!("%{}%", escape_like(needle));
    let conn = open_chat_db(&state.databases_dir)?;
    let mut stmt = conn
        .prepare(
            "SELECT m.id, m.conversation_id, m.role,
                    substr(m.content, max(1, instr(m.content, ?1) - 40), 160) AS snippet
             FROM chat_message m
             WHERE m.content LIKE ?2 ESCAPE '\\'
               AND (?4 IS NULL OR m.conversation_id = ?4)
             ORDER BY m.created_at DESC, m.rowid DESC LIMIT ?3",
        )
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(
            params![
                needle,
                pattern,
                limit.unwrap_or(50).clamp(1, 200),
                conversation_id
            ],
            |r| {
                Ok(ChatSearchHit {
                    message_id: r.get(0)?,
                    conversation_id: r.get(1)?,
                    role: r.get(2)?,
                    snippet: r.get(3)?,
                    source: "fts".to_string(),
                })
            },
        )
        .map_err(|e| e.to_string())?;
    Ok(rows.filter_map(Result::ok).collect())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn migration_preserves_existing_messages_and_persists_parts() {
        let dir = std::env::temp_dir().join(format!("dn-chat-test-{}", Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let conn = Connection::open(dir.join("chat.db")).unwrap();
        conn.execute_batch(
            "CREATE TABLE chat_conversation (id TEXT PRIMARY KEY, title TEXT NOT NULL, model TEXT, pinned INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
             CREATE TABLE chat_message (id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL, role TEXT NOT NULL, content TEXT NOT NULL, created_at INTEGER NOT NULL);
             INSERT INTO chat_conversation VALUES ('c', 'Chat', NULL, 0, 1, 1);
             INSERT INTO chat_message VALUES ('old', 'c', 'user', 'hello', 1);",
        )
        .unwrap();
        drop(conn);
        let conn = open_chat_db(&dir).unwrap();
        assert_eq!(read_user_version(&conn).unwrap(), CURRENT_CHAT_DB_VERSION);
        let parts = serde_json::json!({"parts": [{"kind": "chart", "title": "Sales"}]});
        conn.execute(
            "INSERT INTO chat_message (id, conversation_id, role, content, created_at, parts) VALUES ('new', 'c', 'assistant', 'done', 2, ?1)",
            [parts.to_string()],
        )
        .unwrap();
        drop(conn);
        let conn = open_chat_db(&dir).unwrap();
        let rows: Vec<(String, Option<String>)> = conn
            .prepare("SELECT content, parts FROM chat_message ORDER BY created_at")
            .unwrap()
            .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))
            .unwrap()
            .collect::<Result<_, _>>()
            .unwrap();
        assert_eq!(
            rows,
            vec![
                ("hello".into(), None),
                ("done".into(), Some(parts.to_string()))
            ]
        );
        drop(conn);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn migration_ladder_0_to_1_to_2_and_downgrade_guard() {
        let dir = std::env::temp_dir().join(format!("dn-chat-mig-{}", Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();

        // Fresh v0 DB migrates cleanly to v2
        let conn = open_chat_db(&dir).unwrap();
        assert_eq!(read_user_version(&conn).unwrap(), CURRENT_CHAT_DB_VERSION);
        conn.execute(
            "INSERT INTO chat_conversation (id, title, dataset_id, model, pinned, created_at, updated_at)
             VALUES ('conv1', 'Test', NULL, NULL, 0, 1, 1)",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO chat_message (id, conversation_id, role, content, created_at, parts)
             VALUES ('m1', 'conv1', 'user', 'Bonjour', 1, NULL)",
            [],
        )
        .unwrap();

        // Simulate future schema version (user_version = 99)
        conn.execute_batch("PRAGMA user_version = 99;").unwrap();
        drop(conn);

        // Reopen with downgrade guard: legacy reads succeed, writes rejected with French error
        let conn = open_chat_db(&dir).unwrap();
        let content: String = conn
            .query_row(
                "SELECT content FROM chat_message WHERE id = 'm1'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(content, "Bonjour");

        let write_err = insert_or_reuse_analysis_result(
            &conn,
            InsertAnalysisResultInput {
                source_kind: "verified-metric".into(),
                metric_id: Some("volume".into()),
                metric_variant: Some("kpi-normalized".into()),
                definition_fingerprint: Some("fp1".into()),
                dimension_id: None,
                scope: json!({"v": 1}),
                fields: vec![],
                rows: vec![],
                row_count_total: 0,
                completeness: ResultCompleteness::default(),
                query_text: "SELECT 1".into(),
            },
        )
        .unwrap_err();
        assert!(write_err.contains("version plus récente"));

        drop(conn);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn insert_or_reuse_enforces_500_row_and_1mib_truncation_and_reuses_key() {
        let dir = std::env::temp_dir().join(format!("dn-chat-trunc-{}", Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let conn = open_chat_db(&dir).unwrap();

        // 1) 600 rows -> capped to 500 with truthful row_count_total & truncated
        let mut rows_600 = Vec::new();
        for i in 0..600 {
            let mut m = Map::new();
            m.insert("idx".into(), json!(i));
            rows_600.push(m);
        }
        let res1 = insert_or_reuse_analysis_result(
            &conn,
            InsertAnalysisResultInput {
                source_kind: "verified-metric".into(),
                metric_id: Some("volume".into()),
                metric_variant: Some("kpi-normalized".into()),
                definition_fingerprint: Some("fp_600".into()),
                dimension_id: Some("business-channel".into()),
                scope: json!({"v": 1, "b": 2, "a": 1}),
                fields: vec![],
                rows: rows_600,
                row_count_total: 600,
                completeness: ResultCompleteness::default(),
                query_text: "SELECT idx FROM t".into(),
            },
        )
        .unwrap();
        assert_eq!(res1.rows.len(), 500);
        assert_eq!(res1.row_count_total, 600);
        assert!(res1.truncated);

        // Reuse on identical (definition_fingerprint, dimension_id, canonical scope_hash)
        let res_reused = insert_or_reuse_analysis_result(
            &conn,
            InsertAnalysisResultInput {
                source_kind: "verified-metric".into(),
                metric_id: Some("volume".into()),
                metric_variant: Some("kpi-normalized".into()),
                definition_fingerprint: Some("fp_600".into()),
                dimension_id: Some("business-channel".into()),
                scope: json!({"a": 1, "b": 2, "v": 1}), // different key order, same canonical hash
                fields: vec![],
                rows: vec![],
                row_count_total: 0,
                completeness: ResultCompleteness::default(),
                query_text: "SELECT idx FROM t".into(),
            },
        )
        .unwrap();
        assert_eq!(res_reused.id, res1.id);

        // Pagination via get_analysis_result_from_conn (never executes SQL)
        let page = get_analysis_result_from_conn(
            &conn,
            &AnalysisResultGetInput {
                result_id: res1.id.clone(),
                page: Some(AnalysisResultPage {
                    offset: 10,
                    size: 5,
                }),
            },
        )
        .unwrap();
        assert_eq!(page.rows.len(), 5);
        assert_eq!(page.rows[0]["idx"], json!(10));
        assert!(
            get_analysis_result_from_conn(
                &conn,
                &AnalysisResultGetInput {
                    result_id: res1.id,
                    page: Some(AnalysisResultPage {
                        offset: 0,
                        size: 501,
                    }),
                },
            )
            .is_err()
        );

        // 2) > 1 MiB serialized rows -> truncated below 1 MiB with truthful metadata
        let big_payload = "x".repeat(50_000);
        let mut big_rows = Vec::new();
        for i in 0..30 {
            let mut m = Map::new();
            m.insert("id".into(), json!(i));
            m.insert("blob".into(), json!(big_payload));
            big_rows.push(m);
        }
        let res_big = insert_or_reuse_analysis_result(
            &conn,
            InsertAnalysisResultInput {
                source_kind: "verified-metric".into(),
                metric_id: Some("volume".into()),
                metric_variant: Some("kpi-normalized".into()),
                definition_fingerprint: Some("fp_big".into()),
                dimension_id: None,
                scope: json!({"v": 1}),
                fields: vec![],
                rows: big_rows,
                row_count_total: 30,
                completeness: ResultCompleteness::default(),
                query_text: "SELECT id, blob FROM t".into(),
            },
        )
        .unwrap();
        assert!(res_big.truncated);
        assert_eq!(res_big.row_count_total, 30);
        assert!(res_big.rows.len() < 30);
        assert!(serde_json::to_string(&res_big.rows).unwrap().len() <= MAX_PERSISTED_ROWS_BYTES);

        drop(conn);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn delete_conversation_gcs_unreferenced_results_and_keeps_pinned_results() {
        let dir = std::env::temp_dir().join(format!("dn-chat-gc-{}", Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let conn = open_chat_db(&dir).unwrap();

        conn.execute(
            "INSERT INTO chat_conversation (id, title, dataset_id, model, pinned, created_at, updated_at)
             VALUES ('conv_gc', 'GC', NULL, NULL, 0, 1, 1)",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO chat_message (id, conversation_id, role, content, created_at, parts)
             VALUES ('msg_gc', 'conv_gc', 'assistant', 'ok', 2, NULL)",
            [],
        )
        .unwrap();

        let r_ephemeral = insert_or_reuse_analysis_result(
            &conn,
            InsertAnalysisResultInput {
                source_kind: "verified-metric".into(),
                metric_id: Some("volume".into()),
                metric_variant: Some("v1".into()),
                definition_fingerprint: Some("fp_eph".into()),
                dimension_id: None,
                scope: json!({"v": 1, "k": "eph"}),
                fields: vec![],
                rows: vec![],
                row_count_total: 0,
                completeness: ResultCompleteness::default(),
                query_text: "SELECT 1".into(),
            },
        )
        .unwrap();
        let r_pinned = insert_or_reuse_analysis_result(
            &conn,
            InsertAnalysisResultInput {
                source_kind: "verified-metric".into(),
                metric_id: Some("volume".into()),
                metric_variant: Some("v1".into()),
                definition_fingerprint: Some("fp_pin".into()),
                dimension_id: None,
                scope: json!({"v": 1, "k": "pin"}),
                fields: vec![],
                rows: vec![],
                row_count_total: 0,
                completeness: ResultCompleteness::default(),
                query_text: "SELECT 2".into(),
            },
        )
        .unwrap();

        add_result_ref(&conn, &r_ephemeral.id, "message", "msg_gc").unwrap();
        add_result_ref(&conn, &r_pinned.id, "message", "msg_gc").unwrap();
        add_result_ref(&conn, &r_pinned.id, "pin", "pin_1").unwrap();

        // ON DELETE RESTRICT prevents deleting a still-referenced analysis_result directly
        assert!(
            conn.execute(
                "DELETE FROM analysis_result WHERE id = ?1",
                params![r_pinned.id],
            )
            .is_err()
        );

        delete_conversation_with_gc(&conn, "conv_gc").unwrap();

        // Ephemeral result was GC'd; pinned result survives.
        assert!(
            get_analysis_result_from_conn(
                &conn,
                &AnalysisResultGetInput {
                    result_id: r_ephemeral.id,
                    page: None,
                },
            )
            .is_err()
        );
        assert!(
            get_analysis_result_from_conn(
                &conn,
                &AnalysisResultGetInput {
                    result_id: r_pinned.id,
                    page: None,
                },
            )
            .is_ok()
        );

        drop(conn);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn migration_2_to_3_creates_conversation_and_turn_scope_tables() {
        let dir = std::env::temp_dir().join(format!("dn-chat-v2-v3-{}", Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let conn = Connection::open(dir.join("chat.db")).unwrap();
        conn.execute_batch(
            "CREATE TABLE chat_conversation (id TEXT PRIMARY KEY, title TEXT NOT NULL, dataset_id TEXT, model TEXT, pinned INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
             CREATE TABLE chat_message (id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL, role TEXT NOT NULL, content TEXT NOT NULL, created_at INTEGER NOT NULL, parts TEXT);
             CREATE TABLE analysis_result (id TEXT PRIMARY KEY NOT NULL, source_kind TEXT NOT NULL, metric_id TEXT, metric_variant TEXT, definition_fingerprint TEXT, dimension_id TEXT, scope_hash TEXT NOT NULL, scope_json TEXT NOT NULL, fields_json TEXT NOT NULL, rows_json TEXT NOT NULL, row_count_total INTEGER NOT NULL, truncated INTEGER NOT NULL DEFAULT 0, completeness_json TEXT NOT NULL, query_text TEXT NOT NULL, created_at INTEGER NOT NULL);
             CREATE TABLE analysis_result_ref (result_id TEXT NOT NULL REFERENCES analysis_result(id) ON DELETE RESTRICT, owner_kind TEXT NOT NULL, owner_id TEXT NOT NULL, PRIMARY KEY (result_id, owner_kind, owner_id));
             PRAGMA user_version = 2;",
        )
        .unwrap();
        drop(conn);

        let conn = open_chat_db(&dir).unwrap();
        assert_eq!(read_user_version(&conn).unwrap(), CURRENT_CHAT_DB_VERSION);

        let conv_scope_exists: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'conversation_scope'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        let turn_scope_exists: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'turn_scope'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(conv_scope_exists, 1);
        assert_eq!(turn_scope_exists, 1);

        drop(conn);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn scope_get_set_enforces_optimistic_revision_and_delete_clears_scope() {
        let dir = std::env::temp_dir().join(format!("dn-chat-scope-{}", Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let conn = open_chat_db(&dir).unwrap();

        conn.execute(
            "INSERT INTO chat_conversation (id, title, dataset_id, model, pinned, created_at, updated_at)
             VALUES ('conv_s', 'Scope', NULL, NULL, 0, 1, 1)",
            [],
        )
        .unwrap();

        // Initial get returns revision 0 and unavailable
        let initial = get_conversation_scope_from_conn(&conn, "conv_s", None).unwrap();
        assert_eq!(initial.revision, 0);
        assert!(initial.scope.is_none());
        assert_eq!(initial.status, "unavailable");

        // First set with expectedRevision 0 succeeds -> revision 1
        let scope_v1 = json!({
            "v": 1,
            "datasetId": "ds_1",
            "datasetGeneration": "gen_1",
            "period": { "start": "2026-12-01", "end": "2026-12-04", "timezone": "Africa/Tunis" }
        });
        let set1 = set_conversation_scope_in_conn(
            &conn,
            &ChatScopeSetInput {
                conversation_id: "conv_s".into(),
                expected_revision: 0,
                scope: scope_v1.clone(),
            },
            None,
        )
        .unwrap();
        assert_eq!(set1.revision, 1);
        assert_eq!(set1.scope, Some(scope_v1.clone()));
        assert_eq!(set1.status, "active");

        // Stale expectedRevision 0 fails with revision-conflict
        let conflict = set_conversation_scope_in_conn(
            &conn,
            &ChatScopeSetInput {
                conversation_id: "conv_s".into(),
                expected_revision: 0,
                scope: json!({"v": 1, "datasetId": "ds_2"}),
            },
            None,
        )
        .unwrap_err();
        assert!(conflict.contains("revision-conflict"));

        // Matching expectedRevision 1 succeeds -> revision 2
        let scope_v2 = json!({
            "v": 1,
            "datasetId": "ds_1",
            "datasetGeneration": "gen_1",
            "period": { "start": "2026-12-02", "end": "2026-12-04", "timezone": "Africa/Tunis" }
        });
        let set2 = set_conversation_scope_in_conn(
            &conn,
            &ChatScopeSetInput {
                conversation_id: "conv_s".into(),
                expected_revision: 1,
                scope: scope_v2.clone(),
            },
            None,
        )
        .unwrap();
        assert_eq!(set2.revision, 2);

        let loaded = get_conversation_scope_from_conn(&conn, "conv_s", None).unwrap();
        assert_eq!(loaded.revision, 2);
        assert_eq!(loaded.scope, Some(scope_v2.clone()));

        // Save a turn_scope row and verify chat_history_delete clears both scope tables
        save_turn_scope(&conn, "conv_s", "turn_1", 2, &scope_v2).unwrap();
        let turn_count_before: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM turn_scope WHERE conversation_id = 'conv_s'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(turn_count_before, 1);

        delete_conversation_with_gc(&conn, "conv_s").unwrap();

        let after = get_conversation_scope_from_conn(&conn, "conv_s", None).unwrap();
        assert_eq!(after.revision, 0);
        assert!(after.scope.is_none());
        let turn_count_after: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM turn_scope WHERE conversation_id = 'conv_s'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(turn_count_after, 0);

        drop(conn);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn analysis_result_ref_add_and_remove_gcs_only_when_unreferenced() {
        let dir = std::env::temp_dir().join(format!("dn-chat-ref-gc-{}", Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let conn = open_chat_db(&dir).unwrap();

        let result = insert_or_reuse_analysis_result(
            &conn,
            InsertAnalysisResultInput {
                source_kind: "verified-metric".into(),
                metric_id: Some("successful-amount".into()),
                metric_variant: Some("kpi-normalized".into()),
                definition_fingerprint: Some("fp_ref_gc".into()),
                dimension_id: None,
                scope: json!({"v": 1}),
                fields: vec![],
                rows: vec![],
                row_count_total: 0,
                completeness: ResultCompleteness::default(),
                query_text: "SELECT 1".into(),
            },
        )
        .unwrap();

        add_result_ref(&conn, &result.id, "message", "msg_1").unwrap();
        add_result_ref(&conn, &result.id, "pin", "pin_1").unwrap();

        // Removing message ref leaves pin ref -> result survives
        remove_result_ref_with_gc(&conn, &result.id, "message", "msg_1").unwrap();
        assert!(
            get_analysis_result_from_conn(
                &conn,
                &AnalysisResultGetInput {
                    result_id: result.id.clone(),
                    page: None,
                },
            )
            .is_ok()
        );

        // Removing last pin ref -> result is garbage-collected
        remove_result_ref_with_gc(&conn, &result.id, "pin", "pin_1").unwrap();
        assert!(
            get_analysis_result_from_conn(
                &conn,
                &AnalysisResultGetInput {
                    result_id: result.id,
                    page: None,
                },
            )
            .is_err()
        );

        drop(conn);
        std::fs::remove_dir_all(dir).unwrap();
    }
}
