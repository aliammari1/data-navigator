use crate::state::AppState;
use arrow_ipc::writer::StreamWriter;
use base64::{Engine as _, engine::general_purpose::STANDARD as BASE64};
use duckdb::Connection;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use sha2::{Digest, Sha256};
use sqlparser::ast::Statement;
use sqlparser::dialect::DuckDbDialect;
use sqlparser::parser::Parser;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Instant, SystemTime, UNIX_EPOCH};
use tauri::State;
use ts_rs::TS;

const PARQUET_KEY_NAME: &str = "dn_vault";
static DATASET_GENERATION_SEQ: AtomicU64 = AtomicU64::new(1);

pub(crate) fn next_dataset_generation() -> String {
    let seq = DATASET_GENERATION_SEQ.fetch_add(1, Ordering::Relaxed);
    let raw = uuid::Uuid::new_v4().simple().to_string();
    format!("gen_{seq}_{}", &raw[..12])
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct RegisteredDatasetColumn {
    pub name: String,
    #[serde(rename = "type")]
    pub col_type: String,
    pub nullable: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct RegisteredDataset {
    pub id: String,
    pub display_name: String,
    pub view_name: String,
    pub source_path: String,
    #[serde(default)]
    pub size_bytes: u64,
    pub cache_path: String,
    pub source_format: String,
    pub row_count: i64,
    pub columns: Vec<RegisteredDatasetColumn>,
    pub created_at: String,
    pub updated_at: String,
    #[serde(default)]
    pub generation: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct ParameterizedQueryOutput {
    pub columns: Vec<String>,
    pub rows: Vec<Map<String, Value>>,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct RegisteredDatasetWithPreview {
    #[serde(flatten)]
    pub dataset: RegisteredDataset,
    pub preview_rows: Vec<Map<String, Value>>,
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct DuckDbInitResult {
    pub success: bool,
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct DuckDbStatus {
    pub active: bool,
    pub db_path: Option<String>,
    pub datasets_dir: Option<String>,
    pub read_connections: usize,
    pub pending_reads: usize,
    pub pending_writes: usize,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct QueryMetric {
    pub sql: String,
    pub duration_ms: f64,
    pub timestamp: i64,
    pub row_count: usize,
}

pub struct DuckDbManager {
    pub(crate) conn: Connection,
    pub(crate) datasets_dir: PathBuf,
    pub(crate) datasets: HashMap<String, RegisteredDataset>,
    metrics: Vec<QueryMetric>,
    encryption_enabled: bool,
}

impl DuckDbManager {
    pub fn new(datasets_dir: PathBuf, host_secret: &str) -> Result<Self, String> {
        let conn = Connection::open_in_memory().map_err(|e| format!("DuckDB init error: {e}"))?;
        let _ = conn.execute_batch("SET enable_external_access = true;");

        // Register a 256-bit AES key derived from the vault-backed host secret for DuckDB 2.0 native Parquet encryption.
        let mut hasher = Sha256::new();
        hasher.update(b"dn-parquet-vault-v1:");
        hasher.update(host_secret.as_bytes());
        let key_b64 = BASE64.encode(hasher.finalize());
        let encryption_enabled = conn
            .execute(
                &format!("PRAGMA add_parquet_key('{PARQUET_KEY_NAME}', '{key_b64}')"),
                [],
            )
            .is_ok();

        let mut mgr = Self {
            conn,
            datasets_dir,
            datasets: HashMap::new(),
            metrics: Vec::new(),
            encryption_enabled,
        };
        mgr.restore_manifest();
        Ok(mgr)
    }

    pub(crate) fn encryption_enabled(&self) -> bool {
        self.encryption_enabled
    }

    pub(crate) fn create_parquet_view(
        &self,
        view_name: &str,
        cache_path: &str,
    ) -> Result<(), String> {
        let escaped = escape_sql_str(cache_path);
        if self.encryption_enabled {
            let enc_sql = format!(
                "CREATE OR REPLACE VIEW {} AS SELECT * FROM read_parquet('{escaped}', encryption_config={{footer_key: '{PARQUET_KEY_NAME}'}})",
                quote_ident(view_name)
            );
            if self.conn.execute(&enc_sql, []).is_ok() {
                return Ok(());
            }
        }
        // Fallback for pre-encryption legacy Parquet files
        let plain_sql = format!(
            "CREATE OR REPLACE VIEW {} AS SELECT * FROM read_parquet('{escaped}')",
            quote_ident(view_name)
        );
        self.conn
            .execute(&plain_sql, [])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    fn manifest_path(&self) -> PathBuf {
        self.datasets_dir.join("manifest.json")
    }

    fn save_manifest(&self) {
        let list: Vec<&RegisteredDataset> = self.datasets.values().collect();
        if let Ok(json) = serde_json::to_string_pretty(&list) {
            let tmp = self.datasets_dir.join("manifest.json.tmp");
            if std::fs::write(&tmp, json).is_ok() {
                let _ = std::fs::rename(&tmp, self.manifest_path());
            }
        }
    }

    fn restore_manifest(&mut self) {
        let Ok(raw) = std::fs::read_to_string(self.manifest_path()) else {
            return;
        };
        let Ok(list) = serde_json::from_str::<Vec<RegisteredDataset>>(&raw) else {
            return;
        };
        for mut ds in list {
            ds.created_at = normalize_manifest_timestamp(ds.created_at);
            ds.updated_at = normalize_manifest_timestamp(ds.updated_at);
            // Always resolve cache file relative to current datasets_dir so workspace moves never break views
            let cache_file = self.datasets_dir.join(format!("{}.parquet", ds.id));
            let Ok(metadata) = cache_file.metadata() else {
                continue;
            };
            // Older manifests lack the source size. Use managed storage for those
            // nonempty datasets without reopening external paths after restart.
            if ds.size_bytes == 0 && ds.row_count > 0 {
                ds.size_bytes = metadata.len();
            }
            ds.cache_path = cache_file.to_string_lossy().to_string();
            if ds.generation.is_empty() {
                ds.generation = next_dataset_generation();
            }
            if self
                .create_parquet_view(&ds.view_name, &ds.cache_path)
                .is_ok()
            {
                self.datasets.insert(ds.id.clone(), ds);
            }
        }
    }

    pub fn get_dataset_generation(&self, dataset_id: &str) -> Option<String> {
        self.datasets.get(dataset_id).map(|d| d.generation.clone())
    }

    pub fn get_dataset_schema_fingerprint(&self, dataset_id: &str) -> Option<String> {
        use sha2::{Digest, Sha256};
        let ds = self.datasets.get(dataset_id)?;
        let mut hasher = Sha256::new();
        for col in &ds.columns {
            hasher.update(col.name.as_bytes());
            hasher.update(b":");
            hasher.update(col.col_type.as_bytes());
            hasher.update(b"\n");
        }
        Some(hex::encode(hasher.finalize()))
    }

    pub fn run_parameterized_read_only_query(
        &self,
        sql: &str,
        params: &[Value],
    ) -> Result<ParameterizedQueryOutput, String> {
        assert_single_select_sql(sql)?;
        let bound: Vec<duckdb::types::Value> = params
            .iter()
            .map(json_to_duckdb_value)
            .collect::<Result<Vec<_>, _>>()?;
        let mut stmt = self.conn.prepare(sql).map_err(|e| e.to_string())?;
        let mut rows = stmt
            .query(duckdb::params_from_iter(bound.iter()))
            .map_err(|e| e.to_string())?;
        let columns: Vec<String> = rows
            .as_ref()
            .map(duckdb::Statement::column_names)
            .unwrap_or_default();
        let mut out = Vec::new();
        while let Some(row) = rows.next().map_err(|e| e.to_string())? {
            let mut obj = Map::new();
            for (i, name) in columns.iter().enumerate() {
                let val: duckdb::types::Value = row.get(i).unwrap_or(duckdb::types::Value::Null);
                obj.insert(name.clone(), duckdb_value_to_json(val));
            }
            out.push(obj);
        }
        Ok(ParameterizedQueryOutput { columns, rows: out })
    }

    pub(crate) fn upsert_registered_dataset(
        &mut self,
        mut dataset: RegisteredDataset,
    ) -> RegisteredDataset {
        dataset.generation = next_dataset_generation();
        self.datasets.insert(dataset.id.clone(), dataset.clone());
        self.save_manifest();
        dataset
    }

    fn record_metric(&mut self, sql: &str, started: Instant, row_count: usize) {
        let now_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_or(0, |d| d.as_millis() as i64);
        self.metrics.push(QueryMetric {
            sql: sql.chars().take(500).collect(),
            duration_ms: started.elapsed().as_secs_f64() * 1000.0,
            timestamp: now_ms,
            row_count,
        });
        if self.metrics.len() > 200 {
            let drain = self.metrics.len() - 200;
            self.metrics.drain(0..drain);
        }
    }
}

fn now_iso() -> String {
    chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true)
}

/// Manifests written before the timestamp fix stored Unix seconds as bare numeric
/// strings (e.g. "1796632771"). The renderer parses these fields with `new Date(value)`,
/// which yields Invalid Date for a numeric string, so convert them on read.
fn normalize_manifest_timestamp(raw: String) -> String {
    let Ok(value) = raw.parse::<i64>() else {
        return raw;
    };
    // Only the seconds range the old writer produced; anything else is left untouched.
    if !(1_000_000_000..100_000_000_000).contains(&value) {
        return raw;
    }
    chrono::DateTime::<chrono::Utc>::from_timestamp(value, 0).map_or(raw, |dt| {
        dt.to_rfc3339_opts(chrono::SecondsFormat::Millis, true)
    })
}

fn escape_sql_str(s: &str) -> String {
    s.replace('\'', "''")
}

fn quote_ident(name: &str) -> String {
    format!("\"{}\"", name.replace('"', "\"\""))
}

/// DuckDB file/network/external-access table & scalar functions forbidden in read-only user/LLM SQL.
const BLOCKED_EXTERNAL_SQL_FUNCTIONS: &[&str] = &[
    "read_text",
    "read_blob",
    "read_csv",
    "read_csv_auto",
    "read_parquet",
    "parquet_scan",
    "parquet_metadata",
    "parquet_schema",
    "parquet_file_metadata",
    "parquet_kv_metadata",
    "read_json",
    "read_json_auto",
    "read_json_objects",
    "read_ndjson",
    "read_ndjson_auto",
    "read_ndjson_objects",
    "glob",
    "sniff_csv",
    "iceberg_scan",
    "iceberg_metadata",
    "iceberg_snapshots",
    "sqlite_scan",
    "sqlite_attach",
    "postgres_scan",
    "mysql_scan",
    "read_xlsx",
    "st_read",
    "http_get",
    "duckdb_secrets",
    "which_secret",
];

fn assert_no_external_sql_functions(sql: &str) -> Result<(), String> {
    use sqlparser::tokenizer::{Token, Tokenizer};

    let tokens = Tokenizer::new(&DuckDbDialect {}, sql)
        .tokenize()
        .map_err(|e| format!("SQL tokenization rejected by read-only guard: {e}"))?;

    // Check every identifier token (ignoring whitespace/comments) followed by `(`
    // so string literals are never falsely flagged, while any call to a blocked
    // external-access function anywhere in CTEs/subqueries/FROM clauses is rejected.
    let significant: Vec<&Token> = tokens
        .iter()
        .filter(|t| !matches!(t, Token::Whitespace(_)))
        .collect();
    for pair in significant.windows(2) {
        if let (Token::Word(word), Token::LParen) = (pair[0], pair[1]) {
            let ident = word.value.to_ascii_lowercase();
            if BLOCKED_EXTERNAL_SQL_FUNCTIONS.contains(&ident.as_str()) {
                return Err(format!(
                    "External-access SQL function '{ident}' is forbidden in read-only queries."
                ));
            }
        }
    }
    Ok(())
}

fn validate_read_only_statement(stmt: &Statement) -> Result<(), String> {
    match stmt {
        Statement::Query(_)
        | Statement::ShowTables { .. }
        | Statement::ShowColumns { .. }
        | Statement::ShowVariable { .. }
        | Statement::ExplainTable { .. } => Ok(()),
        Statement::Explain {
            analyze, statement, ..
        } => {
            if *analyze {
                return Err("EXPLAIN ANALYZE is forbidden in read-only queries.".into());
            }
            validate_read_only_statement(statement)
        }
        other => Err(format!(
            "Only read-only SELECT/WITH/DESCRIBE/SHOW/SUMMARIZE/EXPLAIN queries are allowed (got {}).",
            other
                .to_string()
                .split_whitespace()
                .next()
                .unwrap_or("statement")
        )),
    }
}

/// AST-validated read-only SQL guard powered by `sqlparser` (`DuckDbDialect`).
/// Prevents multi-statement injection, DDL/DML, COPY, ATTACH, PRAGMA, EXPLAIN ANALYZE,
/// and external file/network table functions while safely allowing CTEs and DuckDB
/// `SUMMARIZE`/`DESCRIBE`.
pub fn assert_read_only_sql(sql: &str) -> Result<(), String> {
    let trimmed = sql.trim();
    if trimmed.is_empty() {
        return Err("Empty SQL query.".into());
    }
    // Use ASCII byte prefix matching to avoid panicking on case-expanding UTF-8 chars.
    let to_parse =
        if trimmed.len() >= 10 && trimmed.as_bytes()[..10].eq_ignore_ascii_case(b"SUMMARIZE ") {
            trimmed[10..].trim()
        } else if trimmed.len() >= 9 && trimmed.as_bytes()[..9].eq_ignore_ascii_case(b"DESCRIBE ") {
            trimmed[9..].trim()
        } else {
            trimmed
        };

    let dialect = DuckDbDialect {};
    let stmts = Parser::parse_sql(&dialect, to_parse)
        .map_err(|e| format!("SQL syntax rejected by read-only guard: {e}"))?;
    if stmts.len() != 1 {
        return Err("Only a single read-only SQL statement is allowed.".into());
    }
    validate_read_only_statement(&stmts[0])?;
    assert_no_external_sql_functions(to_parse)
}

/// Strict single-statement read-only `SELECT` (including CTE `WITH ... SELECT`) guard
/// for registered metric recipes and parameterized analytical queries.
pub fn assert_single_select_sql(sql: &str) -> Result<(), String> {
    assert_read_only_sql(sql)?;
    let trimmed = sql.trim();
    let dialect = DuckDbDialect {};
    let statements =
        Parser::parse_sql(&dialect, trimmed).map_err(|e| format!("Requête SQL rejetée : {e}"))?;
    if statements.len() != 1 {
        return Err("Une seule instruction SQL SELECT est autorisée.".into());
    }
    match &statements[0] {
        Statement::Query(_) => Ok(()),
        other => Err(format!(
            "Seule une requête SELECT en lecture seule est autorisée (reçu {}).",
            other
                .to_string()
                .split_whitespace()
                .next()
                .unwrap_or("instruction")
        )),
    }
}

fn json_to_duckdb_value(val: &Value) -> Result<duckdb::types::Value, String> {
    match val {
        Value::Null => Ok(duckdb::types::Value::Null),
        Value::Bool(b) => Ok(duckdb::types::Value::Boolean(*b)),
        Value::Number(n) => {
            if let Some(i) = n.as_i64() {
                Ok(duckdb::types::Value::BigInt(i))
            } else if let Some(u) = n.as_u64() {
                Ok(duckdb::types::Value::UBigInt(u))
            } else if let Some(f) = n.as_f64() {
                Ok(duckdb::types::Value::Double(f))
            } else {
                Err("Paramètre numérique SQL invalide.".into())
            }
        }
        Value::String(s) => Ok(duckdb::types::Value::Text(s.clone())),
        Value::Array(_) | Value::Object(_) => Err(
            "Les paramètres SQL doivent être des valeurs scalaires (chaîne, nombre, booléen ou null)."
                .into(),
        ),
    }
}

fn assert_safe_where(where_clause: &str) -> Result<(), String> {
    let probe = format!("SELECT 1 FROM _dn_guard WHERE ({where_clause})");
    assert_read_only_sql(&probe)
}

fn verify_source_file_allowed(file_path: &str, state: &AppState) -> Result<(PathBuf, u64), String> {
    let canon = Path::new(file_path)
        .canonicalize()
        .map_err(|e| format!("Source file not found or inaccessible: {e}"))?;
    let metadata = canon
        .metadata()
        .map_err(|e| format!("Cannot inspect source file: {e}"))?;
    if !metadata.is_file() {
        return Err("Source path is not a file.".into());
    }
    if let Ok(data_canon) = state.data_dir.canonicalize()
        && canon.starts_with(&data_canon)
    {
        return Ok((canon, metadata.len()));
    }
    let granted = state
        .granted_paths
        .lock()
        .map_err(|_| "Granted paths lock poisoned".to_string())?;
    if granted.iter().any(|g| canon.starts_with(g)) {
        return Ok((canon, metadata.len()));
    }
    Err("Refusing to read file outside granted dialog selection or app data directory.".into())
}

fn duckdb_value_to_json(val: duckdb::types::Value) -> Value {
    match val {
        duckdb::types::Value::Null => Value::Null,
        duckdb::types::Value::Boolean(b) => Value::Bool(b),
        duckdb::types::Value::TinyInt(n) => Value::from(n),
        duckdb::types::Value::SmallInt(n) => Value::from(n),
        duckdb::types::Value::Int(n) => Value::from(n),
        duckdb::types::Value::BigInt(n) => Value::from(n),
        duckdb::types::Value::HugeInt(n) => Value::from(n as f64),
        duckdb::types::Value::UTinyInt(n) => Value::from(n),
        duckdb::types::Value::USmallInt(n) => Value::from(n),
        duckdb::types::Value::UInt(n) => Value::from(n),
        duckdb::types::Value::UBigInt(n) => Value::from(n),
        duckdb::types::Value::Float(f) => Value::from(f64::from(f)),
        duckdb::types::Value::Double(f) => Value::from(f),
        duckdb::types::Value::Decimal(d) => Value::String(d.to_string()),
        duckdb::types::Value::Text(s) => Value::String(s),
        duckdb::types::Value::Timestamp(_, v) => Value::from(v),
        duckdb::types::Value::Date32(v) => Value::from(v),
        other => Value::String(format!("{other:?}")),
    }
}

fn query_to_json_rows(conn: &Connection, sql: &str) -> Result<Vec<Map<String, Value>>, String> {
    let mut stmt = conn.prepare(sql).map_err(|e| e.to_string())?;
    let mut rows = stmt.query([]).map_err(|e| e.to_string())?;
    let col_names: Vec<String> = rows
        .as_ref()
        .map(duckdb::Statement::column_names)
        .unwrap_or_default();
    let mut out = Vec::new();
    while let Some(row) = rows.next().map_err(|e| e.to_string())? {
        let mut obj = Map::new();
        for (i, name) in col_names.iter().enumerate() {
            let val: duckdb::types::Value = row.get(i).unwrap_or(duckdb::types::Value::Null);
            obj.insert(name.clone(), duckdb_value_to_json(val));
        }
        out.push(obj);
    }
    Ok(out)
}

fn query_to_arrow_bytes(conn: &Connection, sql: &str) -> Result<(Vec<u8>, usize), String> {
    let mut stmt = conn.prepare(sql).map_err(|e| e.to_string())?;
    let batches: Vec<_> = stmt.query_arrow([]).map_err(|e| e.to_string())?.collect();
    let row_count: usize = batches
        .iter()
        .map(duckdb::arrow::array::RecordBatch::num_rows)
        .sum();
    let mut buf = Vec::new();
    if let Some(first) = batches.first() {
        let schema = first.schema();
        let mut writer = StreamWriter::try_new(&mut buf, &schema).map_err(|e| e.to_string())?;
        for batch in &batches {
            writer.write(batch).map_err(|e| e.to_string())?;
        }
        writer.finish().map_err(|e| e.to_string())?;
    }
    Ok((buf, row_count))
}

fn describe_view(
    conn: &Connection,
    view_name: &str,
) -> Result<Vec<RegisteredDatasetColumn>, String> {
    let mut stmt = conn
        .prepare(&format!(
            "DESCRIBE SELECT * FROM {}",
            quote_ident(view_name)
        ))
        .map_err(|e| e.to_string())?;
    let mut rows = stmt.query([]).map_err(|e| e.to_string())?;
    let mut cols = Vec::new();
    while let Some(row) = rows.next().map_err(|e| e.to_string())? {
        let name: String = row.get(0).unwrap_or_default();
        let col_type: String = row.get(1).unwrap_or_else(|_| "VARCHAR".to_string());
        let null_flag: String = row.get(2).unwrap_or_else(|_| "YES".to_string());
        cols.push(RegisteredDatasetColumn {
            name,
            col_type,
            nullable: null_flag.eq_ignore_ascii_case("YES"),
        });
    }
    Ok(cols)
}

fn sanitize_dataset_slug(display_name: &str) -> String {
    let stem = std::path::Path::new(display_name)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or(display_name);
    let mut slug = String::new();
    let mut prev_underscore = false;
    for ch in stem.chars() {
        if ch.is_ascii_alphanumeric() {
            slug.push(ch.to_ascii_lowercase());
            prev_underscore = false;
        } else if !prev_underscore && !slug.is_empty() {
            slug.push('_');
            prev_underscore = true;
        }
        if slug.len() >= 24 {
            break;
        }
    }
    let trimmed = slug.trim_matches('_');
    if trimmed.is_empty() {
        "data".to_string()
    } else {
        trimmed.to_string()
    }
}

fn generate_dataset_id(display_name: &str) -> String {
    let date = chrono::Local::now().format("%Y%m%d");
    let slug = sanitize_dataset_slug(display_name);
    let raw = uuid::Uuid::new_v4().simple().to_string();
    format!("ds_{date}_{slug}_{}", &raw[..4])
}

#[tauri::command]
pub fn duckdb_init(state: State<'_, AppState>) -> Result<DuckDbInitResult, String> {
    state.ensure_unlocked()?;
    let _mgr = state
        .duckdb()?
        .lock()
        .map_err(|_| "DuckDB lock poisoned".to_string())?;
    Ok(DuckDbInitResult { success: true })
}

#[tauri::command]
pub fn duckdb_get_status(state: State<'_, AppState>) -> Result<DuckDbStatus, String> {
    state.ensure_unlocked()?;
    let mgr = state
        .duckdb()?
        .lock()
        .map_err(|_| "DuckDB lock poisoned".to_string())?;
    Ok(DuckDbStatus {
        active: true,
        db_path: Some(":memory:".to_string()),
        datasets_dir: Some(mgr.datasets_dir.to_string_lossy().to_string()),
        read_connections: 1,
        pending_reads: 0,
        pending_writes: 0,
    })
}

#[tauri::command]
pub fn duckdb_list_datasets(state: State<'_, AppState>) -> Result<Vec<RegisteredDataset>, String> {
    state.ensure_unlocked()?;
    let mgr = state
        .duckdb()?
        .lock()
        .map_err(|_| "DuckDB lock poisoned".to_string())?;
    Ok(mgr.datasets.values().cloned().collect())
}

#[derive(Debug, Deserialize, TS)]
#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase")]
pub struct RegisterCsvPathInput {
    pub file_path: String,
    pub display_name: Option<String>,
    pub has_header: Option<bool>,
    pub delimiter: Option<String>,
    pub sample_size: Option<i64>,
    pub preview_limit: Option<usize>,
    pub encoding: Option<String>,
}

#[tauri::command]
pub fn duckdb_register_csv_path(
    input: RegisterCsvPathInput,
    state: State<'_, AppState>,
) -> Result<RegisteredDatasetWithPreview, String> {
    state.ensure_unlocked()?;
    let (source_canon, size_bytes) = verify_source_file_allowed(&input.file_path, &state)?;
    let display_name = input.display_name.unwrap_or_else(|| {
        source_canon.file_name().map_or_else(
            || "dataset.csv".to_string(),
            |n| n.to_string_lossy().to_string(),
        )
    });

    let id = generate_dataset_id(&display_name);
    let view_name = id.clone();

    let mut mgr = state
        .duckdb()?
        .lock()
        .map_err(|_| "DuckDB lock poisoned".to_string())?;
    let cache_file = mgr.datasets_dir.join(format!("{id}.parquet"));
    let cache_path = cache_file.to_string_lossy().to_string();

    let mut opts = Vec::new();
    if let Some(h) = input.has_header {
        opts.push(format!("header={h}"));
    }
    if let Some(d) = input.delimiter.as_deref().filter(|s| !s.is_empty()) {
        opts.push(format!("delim='{}'", escape_sql_str(d)));
    }
    if let Some(s) = input.sample_size {
        opts.push(format!("sample_size={s}"));
    }
    if let Some(enc) = input.encoding.as_deref() {
        let mapped = match enc {
            "latin-1" => Some("latin-1"),
            "utf-16" => Some("utf-16"),
            "utf-8" => Some("utf-8"),
            _ => None,
        };
        if let Some(e) = mapped {
            opts.push(format!("encoding='{e}'"));
        }
    }
    opts.push("ignore_errors=true".to_string());

    let opts_sql = if opts.is_empty() {
        String::new()
    } else {
        format!(", {}", opts.join(", "))
    };

    let escaped_source = escape_sql_str(&source_canon.to_string_lossy());
    let escaped_cache = escape_sql_str(&cache_path);

    let enc_opt = if mgr.encryption_enabled() {
        format!(", ENCRYPTION_CONFIG {{footer_key: '{PARQUET_KEY_NAME}'}}")
    } else {
        String::new()
    };
    let copy_sql = format!(
        "COPY (SELECT * FROM read_csv_auto('{escaped_source}'{opts_sql})) TO '{escaped_cache}' (FORMAT PARQUET, COMPRESSION ZSTD{enc_opt})"
    );
    let started = Instant::now();
    mgr.conn
        .execute(&copy_sql, [])
        .map_err(|e| format!("CSV ingest failed: {e}"))?;

    mgr.create_parquet_view(&view_name, &cache_path)?;

    let row_count: i64 = mgr
        .conn
        .query_row(
            &format!("SELECT COUNT(*) FROM {}", quote_ident(&view_name)),
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);
    let columns = describe_view(&mgr.conn, &view_name)?;
    let preview_limit = input.preview_limit.unwrap_or(100).min(1000);
    let preview_rows = query_to_json_rows(
        &mgr.conn,
        &format!(
            "SELECT * FROM {} LIMIT {preview_limit}",
            quote_ident(&view_name)
        ),
    )?;
    mgr.record_metric(&copy_sql, started, row_count as usize);

    let ts = now_iso();
    let dataset = RegisteredDataset {
        id: id.clone(),
        display_name,
        view_name,
        source_path: source_canon.to_string_lossy().to_string(),
        size_bytes,
        cache_path,
        source_format: "csv".to_string(),
        row_count,
        columns,
        created_at: ts.clone(),
        updated_at: ts,
        generation: next_dataset_generation(),
    };
    let schema_body: String = dataset
        .columns
        .iter()
        .map(|c| format!("{} ({})", c.name, c.col_type))
        .collect::<Vec<_>>()
        .join(", ");
    crate::search_rag::index_dataset_schema_best_effort(
        &state.data_dir,
        &dataset.id,
        &dataset.display_name,
        &format!(
            "Dataset {} ({} rows): {}",
            dataset.display_name, dataset.row_count, schema_body
        ),
    );
    let dataset = mgr.upsert_registered_dataset(dataset);

    Ok(RegisteredDatasetWithPreview {
        dataset,
        preview_rows,
    })
}

#[derive(Debug, Deserialize, TS)]
#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase")]
pub struct RegisterParquetPathInput {
    pub file_path: String,
    pub display_name: Option<String>,
    pub preview_limit: Option<usize>,
}

#[tauri::command]
pub fn duckdb_register_parquet_path(
    input: RegisterParquetPathInput,
    state: State<'_, AppState>,
) -> Result<RegisteredDatasetWithPreview, String> {
    state.ensure_unlocked()?;
    let (source_canon, size_bytes) = verify_source_file_allowed(&input.file_path, &state)?;
    let display_name = input.display_name.unwrap_or_else(|| {
        source_canon.file_name().map_or_else(
            || "dataset.parquet".to_string(),
            |n| n.to_string_lossy().to_string(),
        )
    });

    let id = generate_dataset_id(&display_name);
    let view_name = id.clone();

    let mut mgr = state
        .duckdb()?
        .lock()
        .map_err(|_| "DuckDB lock poisoned".to_string())?;
    let cache_file = mgr.datasets_dir.join(format!("{id}.parquet"));
    std::fs::copy(&source_canon, &cache_file)
        .map_err(|e| format!("Failed to cache Parquet file: {e}"))?;
    let cache_path = cache_file.to_string_lossy().to_string();
    let escaped_cache = escape_sql_str(&cache_path);

    let started = Instant::now();
    let view_sql = format!(
        "CREATE OR REPLACE VIEW {} AS SELECT * FROM read_parquet('{escaped_cache}')",
        quote_ident(&view_name)
    );
    mgr.conn.execute(&view_sql, []).map_err(|e| e.to_string())?;

    let row_count: i64 = mgr
        .conn
        .query_row(
            &format!("SELECT COUNT(*) FROM {}", quote_ident(&view_name)),
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);
    let columns = describe_view(&mgr.conn, &view_name)?;
    let preview_limit = input.preview_limit.unwrap_or(100).min(1000);
    let preview_rows = query_to_json_rows(
        &mgr.conn,
        &format!(
            "SELECT * FROM {} LIMIT {preview_limit}",
            quote_ident(&view_name)
        ),
    )?;
    mgr.record_metric(&view_sql, started, row_count as usize);

    let ts = now_iso();
    let dataset = RegisteredDataset {
        id: id.clone(),
        display_name,
        view_name,
        source_path: source_canon.to_string_lossy().to_string(),
        size_bytes,
        cache_path,
        source_format: "parquet".to_string(),
        row_count,
        columns,
        created_at: ts.clone(),
        updated_at: ts,
        generation: next_dataset_generation(),
    };
    let schema_body: String = dataset
        .columns
        .iter()
        .map(|c| format!("{} ({})", c.name, c.col_type))
        .collect::<Vec<_>>()
        .join(", ");
    crate::search_rag::index_dataset_schema_best_effort(
        &state.data_dir,
        &dataset.id,
        &dataset.display_name,
        &format!(
            "Dataset {} ({} rows): {}",
            dataset.display_name, dataset.row_count, schema_body
        ),
    );
    let dataset = mgr.upsert_registered_dataset(dataset);

    Ok(RegisteredDatasetWithPreview {
        dataset,
        preview_rows,
    })
}

#[derive(Debug, Deserialize, TS)]
#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase")]
pub struct PreviewDatasetInput {
    pub dataset_id: String,
    pub limit: Option<usize>,
    pub offset: Option<usize>,
}

#[tauri::command]
pub fn duckdb_preview_dataset(
    input: PreviewDatasetInput,
    state: State<'_, AppState>,
) -> Result<Vec<Map<String, Value>>, String> {
    state.ensure_unlocked()?;
    let mut mgr = state
        .duckdb()?
        .lock()
        .map_err(|_| "DuckDB lock poisoned".to_string())?;
    let view = mgr
        .datasets
        .get(&input.dataset_id)
        .ok_or_else(|| format!("Dataset not found: {}", input.dataset_id))?
        .view_name
        .clone();
    let limit = input.limit.unwrap_or(100).min(5000);
    let offset = input.offset.unwrap_or(0);
    let sql = format!(
        "SELECT * FROM {} LIMIT {limit} OFFSET {offset}",
        quote_ident(&view)
    );
    let started = Instant::now();
    let rows = query_to_json_rows(&mgr.conn, &sql)?;
    mgr.record_metric(&sql, started, rows.len());
    Ok(rows)
}

#[derive(Debug, Deserialize, TS)]
#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase")]
pub struct DatasetOnlyInput {
    pub dataset_id: String,
}

#[tauri::command]
pub fn duckdb_summarize_dataset(
    input: DatasetOnlyInput,
    state: State<'_, AppState>,
) -> Result<Vec<Map<String, Value>>, String> {
    state.ensure_unlocked()?;
    let mut mgr = state
        .duckdb()?
        .lock()
        .map_err(|_| "DuckDB lock poisoned".to_string())?;
    let view = mgr
        .datasets
        .get(&input.dataset_id)
        .ok_or_else(|| format!("Dataset not found: {}", input.dataset_id))?
        .view_name
        .clone();
    let sql = format!("SUMMARIZE SELECT * FROM {}", quote_ident(&view));
    let started = Instant::now();
    let rows = query_to_json_rows(&mgr.conn, &sql)?;
    mgr.record_metric(&sql, started, rows.len());
    Ok(rows)
}

#[derive(Debug, Deserialize, TS)]
#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase")]
pub struct ExportDatasetInput {
    pub dataset_id: String,
    pub target_path: String,
}

#[tauri::command]
pub fn duckdb_export_dataset(
    input: ExportDatasetInput,
    state: State<'_, AppState>,
) -> Result<(), String> {
    state.ensure_unlocked()?;
    let safe_target = crate::fs_ops::verify_save_target_allowed(&state, &input.target_path)?;
    let safe_target_str = safe_target.to_string_lossy().to_string();
    let mgr = state
        .duckdb()?
        .lock()
        .map_err(|_| "DuckDB lock poisoned".to_string())?;
    let view = mgr
        .datasets
        .get(&input.dataset_id)
        .ok_or_else(|| format!("Dataset not found: {}", input.dataset_id))?
        .view_name
        .clone();
    let ext = safe_target
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("parquet")
        .to_lowercase();
    let fmt = if ext == "csv" {
        "FORMAT CSV, HEADER"
    } else {
        "FORMAT PARQUET"
    };
    let sql = format!(
        "COPY (SELECT * FROM {}) TO '{}' ({fmt})",
        quote_ident(&view),
        escape_sql_str(&safe_target_str)
    );
    mgr.conn.execute(&sql, []).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn duckdb_delete_dataset(
    input: DatasetOnlyInput,
    state: State<'_, AppState>,
) -> Result<(), String> {
    state.ensure_unlocked()?;
    let mut mgr = state
        .duckdb()?
        .lock()
        .map_err(|_| "DuckDB lock poisoned".to_string())?;
    if let Some(info) = mgr.datasets.remove(&input.dataset_id) {
        let _ = mgr.conn.execute(
            &format!("DROP VIEW IF EXISTS {}", quote_ident(&info.view_name)),
            [],
        );
        let parquet = mgr.datasets_dir.join(format!("{}.parquet", info.id));
        let _ = std::fs::remove_file(parquet);
        mgr.save_manifest();
    }
    Ok(())
}

#[tauri::command]
pub fn duckdb_get_query_metrics(state: State<'_, AppState>) -> Result<Vec<QueryMetric>, String> {
    state.ensure_unlocked()?;
    let mgr = state
        .duckdb()?
        .lock()
        .map_err(|_| "DuckDB lock poisoned".to_string())?;
    Ok(mgr.metrics.clone())
}

#[tauri::command]
pub fn duckdb_clear_query_metrics(state: State<'_, AppState>) -> Result<(), String> {
    state.ensure_unlocked()?;
    let mut mgr = state
        .duckdb()?
        .lock()
        .map_err(|_| "DuckDB lock poisoned".to_string())?;
    mgr.metrics.clear();
    Ok(())
}

#[tauri::command]
pub fn duckdb_run_read_only_query(
    sql: String,
    state: State<'_, AppState>,
) -> Result<Vec<Map<String, Value>>, String> {
    state.ensure_unlocked()?;
    assert_read_only_sql(&sql)?;
    let mut mgr = state
        .duckdb()?
        .lock()
        .map_err(|_| "DuckDB lock poisoned".to_string())?;
    let started = Instant::now();
    let rows = query_to_json_rows(&mgr.conn, &sql)?;
    mgr.record_metric(&sql, started, rows.len());
    Ok(rows)
}

/// Execute a read-only SQL query and return raw Apache Arrow IPC stream bytes over Tauri IPC.
#[tauri::command]
pub fn duckdb_run_read_only_query_arrow(
    sql: String,
    state: State<'_, AppState>,
) -> Result<tauri::ipc::Response, String> {
    state.ensure_unlocked()?;
    assert_read_only_sql(&sql)?;
    let mut mgr = state
        .duckdb()?
        .lock()
        .map_err(|_| "DuckDB lock poisoned".to_string())?;
    let started = Instant::now();
    let (buf, row_count) = query_to_arrow_bytes(&mgr.conn, &sql)?;
    mgr.record_metric(&sql, started, row_count);
    Ok(tauri::ipc::Response::new(buf))
}

#[derive(Debug, Deserialize, TS)]
#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase")]
pub struct ProfileColumnDetailInput {
    pub dataset_id: String,
    pub column: String,
    pub top_k: Option<usize>,
    pub bin_count: Option<usize>,
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct TopValueEntry {
    pub value: Value,
    pub count: Option<i64>,
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct HistogramBin {
    pub bin: String,
    pub count: i64,
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct ColumnDetail {
    pub column: String,
    pub distinct_approx: i64,
    pub top_values: Vec<TopValueEntry>,
    pub histogram: Vec<HistogramBin>,
}

#[tauri::command]
pub fn duckdb_profile_column_detail(
    input: ProfileColumnDetailInput,
    state: State<'_, AppState>,
) -> Result<ColumnDetail, String> {
    state.ensure_unlocked()?;
    let mgr = state
        .duckdb()?
        .lock()
        .map_err(|_| "DuckDB lock poisoned".to_string())?;
    let view = mgr
        .datasets
        .get(&input.dataset_id)
        .ok_or_else(|| format!("Dataset not found: {}", input.dataset_id))?
        .view_name
        .clone();
    let col = quote_ident(&input.column);
    let view_q = quote_ident(&view);
    let top_k = input.top_k.unwrap_or(10).min(100);

    let distinct_approx: i64 = mgr
        .conn
        .query_row(
            &format!("SELECT APPROX_COUNT_DISTINCT({col}) FROM {view_q}"),
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);

    let top_rows = query_to_json_rows(
        &mgr.conn,
        &format!(
            "SELECT {col} AS val, COUNT(*) AS cnt FROM {view_q} WHERE {col} IS NOT NULL GROUP BY 1 ORDER BY 2 DESC LIMIT {top_k}"
        ),
    )?;
    let top_values = top_rows
        .into_iter()
        .map(|m| TopValueEntry {
            value: m.get("val").cloned().unwrap_or(Value::Null),
            count: m.get("cnt").and_then(serde_json::Value::as_i64),
        })
        .collect();

    let bins = input.bin_count.unwrap_or(10).clamp(2, 50) as i64;
    let mut histogram = Vec::new();
    let minmax: Option<(f64, f64)> = mgr
        .conn
        .query_row(
            &format!(
                "SELECT TRY_CAST(MIN({col}) AS DOUBLE), TRY_CAST(MAX({col}) AS DOUBLE) FROM {view_q} WHERE {col} IS NOT NULL"
            ),
            [],
            |r| Ok((r.get::<_, Option<f64>>(0)?, r.get::<_, Option<f64>>(1)?)),
        )
        .ok()
        .and_then(|(lo, hi)| match (lo, hi) {
            (Some(a), Some(b)) if a.is_finite() && b.is_finite() && b > a => Some((a, b)),
            _ => None,
        });

    if let Some((min_v, max_v)) = minmax {
        let step = (max_v - min_v) / (bins as f64);
        let hist_sql = format!(
            "SELECT LEAST(GREATEST(CAST(FLOOR((TRY_CAST({col} AS DOUBLE) - {min_v}) / {step}) AS BIGINT), 0), {}) AS bucket, COUNT(*) AS cnt FROM {view_q} WHERE TRY_CAST({col} AS DOUBLE) IS NOT NULL GROUP BY 1 ORDER BY 1",
            bins - 1
        );
        if let Ok(hrows) = query_to_json_rows(&mgr.conn, &hist_sql) {
            for r in hrows {
                if let (Some(b), Some(cnt)) = (
                    r.get("bucket").and_then(serde_json::Value::as_i64),
                    r.get("cnt").and_then(serde_json::Value::as_i64),
                ) {
                    let lo = min_v + (b as f64) * step;
                    let hi = lo + step;
                    histogram.push(HistogramBin {
                        bin: format!("{lo:.2}–{hi:.2}"),
                        count: cnt,
                    });
                }
            }
        }
    }

    Ok(ColumnDetail {
        column: input.column,
        distinct_approx,
        top_values,
        histogram,
    })
}

#[derive(Debug, Deserialize, TS)]
#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase")]
pub struct CountRowsInput {
    pub dataset_id: String,
    #[serde(rename = "where")]
    pub where_clause: Option<String>,
}

#[tauri::command]
pub fn duckdb_count_rows(input: CountRowsInput, state: State<'_, AppState>) -> Result<i64, String> {
    state.ensure_unlocked()?;
    let mgr = state
        .duckdb()?
        .lock()
        .map_err(|_| "DuckDB lock poisoned".to_string())?;
    let view = mgr
        .datasets
        .get(&input.dataset_id)
        .ok_or_else(|| format!("Dataset not found: {}", input.dataset_id))?
        .view_name
        .clone();
    let where_sql = if let Some(w) = input
        .where_clause
        .as_deref()
        .filter(|s| !s.trim().is_empty())
    {
        assert_safe_where(w)?;
        format!(" WHERE {w}")
    } else {
        String::new()
    };
    let count: i64 = mgr
        .conn
        .query_row(
            &format!("SELECT COUNT(*) FROM {}{where_sql}", quote_ident(&view)),
            [],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    Ok(count)
}

#[derive(Debug, Deserialize, TS)]
#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase")]
pub struct KeysetSortKey {
    pub column: String,
    pub direction: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct KeysetCursor {
    pub sort_values: Vec<Value>,
    pub rowid: i64,
}

#[derive(Debug, Deserialize, TS)]
#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase")]
pub struct KeysetPageInput {
    pub dataset_id: String,
    pub sort_keys: Vec<KeysetSortKey>,
    pub limit: usize,
    #[serde(rename = "where")]
    pub where_clause: Option<String>,
    pub cursor: Option<KeysetCursor>,
    pub columns: Option<Vec<String>>,
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct KeysetPageResult {
    pub arrow: Vec<u8>,
    pub next_cursor: Option<KeysetCursor>,
    pub row_count: usize,
}

#[tauri::command]
pub fn duckdb_fetch_keyset_page(
    input: KeysetPageInput,
    state: State<'_, AppState>,
) -> Result<KeysetPageResult, String> {
    state.ensure_unlocked()?;
    let mut mgr = state
        .duckdb()?
        .lock()
        .map_err(|_| "DuckDB lock poisoned".to_string())?;
    let view = mgr
        .datasets
        .get(&input.dataset_id)
        .ok_or_else(|| format!("Dataset not found: {}", input.dataset_id))?
        .view_name
        .clone();
    let cols_sql = match input.columns.as_deref() {
        Some(cols) if !cols.is_empty() => cols
            .iter()
            .map(|c| quote_ident(c))
            .collect::<Vec<_>>()
            .join(", "),
        _ => "*".to_string(),
    };
    let where_sql = if let Some(w) = input
        .where_clause
        .as_deref()
        .filter(|s| !s.trim().is_empty())
    {
        assert_safe_where(w)?;
        format!(" WHERE {w}")
    } else {
        String::new()
    };
    let order_sql = if input.sort_keys.is_empty() {
        String::new()
    } else {
        let parts: Vec<String> = input
            .sort_keys
            .iter()
            .map(|k| {
                let dir = if k
                    .direction
                    .as_deref()
                    .unwrap_or("ASC")
                    .eq_ignore_ascii_case("DESC")
                {
                    "DESC"
                } else {
                    "ASC"
                };
                format!("{} {dir}", quote_ident(&k.column))
            })
            .collect();
        format!(" ORDER BY {}", parts.join(", "))
    };
    let offset = input.cursor.as_ref().map_or(0, |c| c.rowid.max(0));
    let limit = input.limit.clamp(1, 10_000);
    let sql = format!(
        "SELECT {cols_sql} FROM {}{where_sql}{order_sql} LIMIT {limit} OFFSET {offset}",
        quote_ident(&view)
    );
    let started = Instant::now();
    let (arrow, row_count) = query_to_arrow_bytes(&mgr.conn, &sql)?;
    mgr.record_metric(&sql, started, row_count);
    let next_cursor = if row_count == limit {
        Some(KeysetCursor {
            sort_values: Vec::new(),
            rowid: offset + row_count as i64,
        })
    } else {
        None
    };
    Ok(KeysetPageResult {
        arrow,
        next_cursor,
        row_count,
    })
}

#[tauri::command]
pub fn duckdb_cancel_queries(
    _token: String,
    state: State<'_, AppState>,
) -> Result<DuckDbInitResult, String> {
    state.ensure_unlocked()?;
    Ok(DuckDbInitResult { success: true })
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct DatasetVersionInfo {
    pub version: u32,
    pub path: String,
    pub size_bytes: u64,
}

/// Create an encrypted point-in-time Parquet snapshot of a registered dataset for local time-travel.
#[tauri::command]
pub fn duckdb_snapshot_dataset_version(
    dataset_id: String,
    state: State<'_, AppState>,
) -> Result<DatasetVersionInfo, String> {
    state.ensure_unlocked()?;
    let mgr = state
        .duckdb()?
        .lock()
        .map_err(|_| "DuckDB lock poisoned".to_string())?;
    let view = mgr
        .datasets
        .get(&dataset_id)
        .ok_or_else(|| format!("Dataset not found: {dataset_id}"))?
        .view_name
        .clone();

    let versions_dir = mgr.datasets_dir.join("versions").join(&dataset_id);
    std::fs::create_dir_all(&versions_dir).map_err(|e| e.to_string())?;
    let mut next_ver = 1u32;
    if let Ok(entries) = std::fs::read_dir(&versions_dir) {
        for e in entries.flatten() {
            if let Some(stem) = e.path().file_stem().and_then(|s| s.to_str())
                && let Some(n) = stem.strip_prefix('v').and_then(|s| s.parse::<u32>().ok())
            {
                next_ver = next_ver.max(n + 1);
            }
        }
    }
    let out_file = versions_dir.join(format!("v{next_ver}.parquet"));
    let out_str = out_file.to_string_lossy().to_string();
    let enc_opt = if mgr.encryption_enabled() {
        format!(", ENCRYPTION_CONFIG {{footer_key: '{PARQUET_KEY_NAME}'}}")
    } else {
        String::new()
    };
    let sql = format!(
        "COPY (SELECT * FROM {}) TO '{}' (FORMAT PARQUET, COMPRESSION ZSTD{enc_opt})",
        quote_ident(&view),
        escape_sql_str(&out_str)
    );
    mgr.conn.execute(&sql, []).map_err(|e| e.to_string())?;
    let size_bytes = std::fs::metadata(&out_file).map_or(0, |m| m.len());
    Ok(DatasetVersionInfo {
        version: next_ver,
        path: out_str,
        size_bytes,
    })
}

#[tauri::command]
pub fn duckdb_list_dataset_versions(
    dataset_id: String,
    state: State<'_, AppState>,
) -> Result<Vec<DatasetVersionInfo>, String> {
    state.ensure_unlocked()?;
    if dataset_id.is_empty()
        || !dataset_id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        return Err("Invalid dataset_id.".to_string());
    }
    let mgr = state
        .duckdb()?
        .lock()
        .map_err(|_| "DuckDB lock poisoned".to_string())?;
    let versions_root = mgr.datasets_dir.join("versions");
    let versions_dir = crate::fs_ops::resolve_contained_path(&versions_root, &dataset_id)?;
    if !versions_dir.exists() {
        return Ok(Vec::new());
    }
    let mut out = Vec::new();
    if let Ok(entries) = std::fs::read_dir(&versions_dir) {
        for e in entries.flatten() {
            let p = e.path();
            if let Some(stem) = p.file_stem().and_then(|s| s.to_str())
                && let Some(v) = stem.strip_prefix('v').and_then(|s| s.parse::<u32>().ok())
            {
                let size_bytes = std::fs::metadata(&p).map_or(0, |m| m.len());
                out.push(DatasetVersionInfo {
                    version: v,
                    path: p.to_string_lossy().to_string(),
                    size_bytes,
                });
            }
        }
    }
    out.sort_by_key(|v| v.version);
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::{
        DuckDbManager, RegisteredDataset, assert_read_only_sql, assert_single_select_sql,
        normalize_manifest_timestamp, now_iso,
    };
    use serde_json::json;

    #[test]
    fn ast_guard_allows_select_cte_and_string_literals() {
        assert!(assert_read_only_sql("SELECT 'DROP TABLE x' AS note, COUNT(*) FROM t").is_ok());
        assert!(assert_read_only_sql("WITH cte AS (SELECT 1 AS a) SELECT * FROM cte").is_ok());
        assert!(assert_read_only_sql("SUMMARIZE SELECT * FROM ds_1").is_ok());
    }

    #[test]
    fn ast_guard_rejects_ddl_dml_and_multi_statement() {
        assert!(assert_read_only_sql("DROP TABLE ds_1").is_err());
        assert!(assert_read_only_sql("SELECT 1; DROP TABLE ds_1").is_err());
        assert!(assert_read_only_sql("COPY (SELECT 1) TO '/tmp/evil.csv'").is_err());
        assert!(assert_read_only_sql("PRAGMA disable_object_cache").is_err());
    }

    #[test]
    fn single_select_guard_rejects_non_select_and_multi_statement() {
        assert!(assert_single_select_sql("SELECT 1 AS x").is_ok());
        assert!(assert_single_select_sql("WITH c AS (SELECT 1 AS x) SELECT * FROM c").is_ok());
        assert!(assert_single_select_sql("SUMMARIZE SELECT 1").is_err());
        assert!(assert_single_select_sql("DESCRIBE SELECT 1").is_err());
        assert!(assert_single_select_sql("SHOW TABLES").is_err());
        assert!(assert_single_select_sql("SELECT 1; SELECT 2").is_err());
        assert!(assert_single_select_sql("DROP TABLE t").is_err());
    }

    #[test]
    fn manifest_timestamps_are_rfc3339_and_legacy_seconds_are_migrated() {
        let iso = now_iso();
        assert!(chrono::DateTime::parse_from_rfc3339(&iso).is_ok(), "{iso}");

        let migrated = normalize_manifest_timestamp("1796632771".into());
        let parsed = chrono::DateTime::parse_from_rfc3339(&migrated).unwrap();
        assert_eq!(parsed.timestamp(), 1_796_632_771);

        let untouched = "2026-01-02T03:04:05Z".to_string();
        assert_eq!(normalize_manifest_timestamp(untouched.clone()), untouched);
    }

    #[test]
    fn dataset_generation_changes_on_replacement_and_parameterized_query_binds_safely() {
        let dir = std::env::temp_dir().join(format!("dn-duckdb-test-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let mut mgr =
            DuckDbManager::new(dir.clone(), "test-secret-012345678901234567890123").unwrap();

        let base = RegisteredDataset {
            id: "ds_tx".into(),
            display_name: "tx.csv".into(),
            view_name: "ds_tx".into(),
            source_path: "/tmp/tx.csv".into(),
            size_bytes: 0,
            cache_path: "/tmp/tx.parquet".into(),
            source_format: "csv".into(),
            row_count: 2,
            columns: vec![],
            created_at: "1".into(),
            updated_at: "1".into(),
            generation: String::new(),
        };
        let first = mgr.upsert_registered_dataset(base.clone());
        assert!(!first.generation.is_empty());
        assert_eq!(
            mgr.get_dataset_generation("ds_tx").as_deref(),
            Some(first.generation.as_str())
        );

        let replaced = mgr.upsert_registered_dataset(base);
        assert_ne!(first.generation, replaced.generation);
        assert_eq!(
            mgr.get_dataset_generation("ds_tx").as_deref(),
            Some(replaced.generation.as_str())
        );

        mgr.conn
            .execute_batch(
                "CREATE TABLE tx_sample (channel VARCHAR, amount DOUBLE);
                 INSERT INTO tx_sample VALUES ('USSD', 100.0), ('APP', 250.5), ('O''Reilly', 50.0);",
            )
            .unwrap();

        let out = mgr
            .run_parameterized_read_only_query(
                "SELECT channel, amount FROM tx_sample WHERE channel = ? OR amount >= ? ORDER BY amount DESC",
                &[json!("O'Reilly"), json!(200.0)],
            )
            .unwrap();
        assert_eq!(out.columns, vec!["channel", "amount"]);
        assert_eq!(out.rows.len(), 2);
        assert_eq!(out.rows[0]["channel"], json!("APP"));
        assert_eq!(out.rows[1]["channel"], json!("O'Reilly"));

        // Injection string in parameter stays a literal value, never breaks out of SQL.
        let inj = mgr
            .run_parameterized_read_only_query(
                "SELECT channel FROM tx_sample WHERE channel = ?",
                &[json!("' OR 1=1 --")],
            )
            .unwrap();
        assert!(inj.rows.is_empty());

        // Rejects non-SELECT and multi-statement queries.
        assert!(
            mgr.run_parameterized_read_only_query("SELECT 1; DROP TABLE tx_sample", &[])
                .is_err()
        );
        assert!(
            mgr.run_parameterized_read_only_query("DESCRIBE tx_sample", &[])
                .is_err()
        );

        let _ = std::fs::remove_dir_all(dir);
    }
}
