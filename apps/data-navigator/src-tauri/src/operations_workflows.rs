//! Native Rust workflows for Moudir Operations (Slices 4, 5 & 6):
//! - Slice 4: Investigations, findings, and contradiction event logs
//! - Slice 5: Editable operations briefs with optimistic revisions, pending proposals, and actions
//! - Slice 6: Explicit source families, saved analyses, and idempotent import-triggered refresh runs
use ts_rs::TS;

use crate::chat::{add_result_ref, canonical_scope_hash, ensure_chat_db_writable, open_chat_db};
use crate::state::AppState;
use chrono::Utc;
use rusqlite::{Connection, OptionalExtension, params};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};
use std::collections::HashSet;
use tauri::State;
use uuid::Uuid;

// ============================================================================
// Slice 4 — Investigations & Findings
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct RecordFindingInput {
    #[serde(default)]
    pub investigation_id: Option<String>,
    #[serde(default)]
    pub objective_fr: Option<String>,
    pub kind: String,
    #[serde(default)]
    pub statement_fr: String,
    pub status: String,
    #[serde(default)]
    pub evidence: Vec<String>,
    #[serde(default)]
    pub next_check_fr: Option<String>,
    #[serde(default)]
    pub finding_id: Option<String>,
    #[serde(default)]
    pub reason_fr: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct RecordFindingResult {
    pub v: u32,
    pub investigation_id: String,
    pub finding_id: String,
    pub status: String,
    #[serde(default)]
    #[serde(skip_serializing_if = "Option::is_none")]
    pub event_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct InvestigationGetInput {
    pub investigation_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct FindingEventRecord {
    pub id: String,
    pub finding_id: String,
    pub from_status: String,
    pub to_status: String,
    pub reason_fr: Option<String>,
    pub evidence: Vec<String>,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct FindingWithEvents {
    pub id: String,
    pub investigation_id: String,
    pub kind: String,
    pub statement_fr: String,
    pub status: String,
    pub evidence: Vec<String>,
    pub next_check_fr: Option<String>,
    pub created_at: i64,
    pub events: Vec<FindingEventRecord>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct InvestigationDetail {
    pub v: u32,
    pub id: String,
    pub conversation_id: String,
    pub objective_fr: String,
    pub scope: Value,
    pub status: String,
    pub created_at: i64,
    pub updated_at: i64,
    pub findings: Vec<FindingWithEvents>,
}

fn is_empty_scope(scope: &Value) -> bool {
    match scope {
        Value::Null => true,
        Value::Object(map) => map.is_empty(),
        _ => false,
    }
}

fn is_comparison_result_scope(res_scope: &Value) -> bool {
    if res_scope
        .get("isComparison")
        .and_then(Value::as_bool)
        .unwrap_or(false)
    {
        return true;
    }
    res_scope
        .get("comparison")
        .and_then(|c| c.get("rule"))
        .and_then(Value::as_str)
        .is_some_and(|rule| {
            matches!(
                rule,
                "previous-period" | "previous-day" | "same-day-last-week" | "custom"
            )
        })
}

fn verify_evidence_scope_compatible(
    conn: &Connection,
    inv_scope: &Value,
    result_id: &str,
) -> Result<(), String> {
    let scope_json: Option<String> = conn
        .query_row(
            "SELECT scope_json FROM analysis_result WHERE id = ?1",
            params![result_id],
            |r| r.get(0),
        )
        .optional()
        .map_err(|e| e.to_string())?;

    let scope_json =
        scope_json.ok_or_else(|| format!("Résultat vérifié introuvable : {result_id}."))?;

    if is_empty_scope(inv_scope) {
        return Ok(());
    }

    let res_scope: Value = serde_json::from_str(&scope_json).unwrap_or(Value::Null);
    if canonical_scope_hash(inv_scope) == canonical_scope_hash(&res_scope) {
        return Ok(());
    }

    if is_comparison_result_scope(&res_scope) {
        let inv_ds = inv_scope.get("datasetId").and_then(Value::as_str);
        let res_ds = res_scope.get("datasetId").and_then(Value::as_str);
        if inv_ds.is_none() || res_ds.is_none() || inv_ds == res_ds {
            return Ok(());
        }
    }

    Err(format!(
        "Le périmètre du résultat vérifié {result_id} diffère du périmètre de l'investigation (hors résultat de comparaison)."
    ))
}

pub fn record_finding_in_db(
    conn: &Connection,
    conversation_id: &str,
    scope: &Value,
    input: &RecordFindingInput,
) -> Result<RecordFindingResult, String> {
    ensure_chat_db_writable(conn)?;

    let kind = input.kind.trim();
    if !matches!(kind, "constat" | "hypothese") {
        return Err(format!(
            "Type de constatation invalide : « {kind} ». Valeurs autorisées : constat, hypothese."
        ));
    }

    let status = input.status.trim();
    if !matches!(status, "etabli" | "a-verifier" | "contredit" | "abandonne") {
        return Err(format!(
            "Statut de constatation invalide : « {status} ». Valeurs autorisées : etabli, a-verifier, contredit, abandonne."
        ));
    }

    if kind == "constat" && input.evidence.is_empty() && input.finding_id.is_none() {
        return Err(
            "Un constat exige au moins un résultat vérifié comme preuve (evidence).".into(),
        );
    }

    if kind == "hypothese" && status == "etabli" {
        return Err(
            "Une hypothèse ne peut pas être marquée « etabli » ; utilisez « a-verifier » ou enregistrez un constat appuyé sur des preuves."
                .into(),
        );
    }

    let now = Utc::now().timestamp_millis();

    // Resolve or create the parent investigation.
    let (investigation_id, inv_scope): (String, Value) = if let Some(inv_id) = input
        .investigation_id
        .as_deref()
        .filter(|s| !s.trim().is_empty())
    {
        let existing: Option<String> = conn
            .query_row(
                "SELECT scope_json FROM investigation WHERE id = ?1",
                params![inv_id],
                |r| r.get(0),
            )
            .optional()
            .map_err(|e| e.to_string())?;
        let existing_scope_json =
            existing.ok_or_else(|| format!("Investigation introuvable : {inv_id}."))?;
        let parsed: Value = serde_json::from_str(&existing_scope_json).unwrap_or(Value::Null);
        (inv_id.to_string(), parsed)
    } else if let Some(fid) = input.finding_id.as_deref().filter(|s| !s.trim().is_empty()) {
        let row: Option<(String, String)> = conn
            .query_row(
                "SELECT i.id, i.scope_json
                 FROM investigation i
                 JOIN finding f ON f.investigation_id = i.id
                 WHERE f.id = ?1",
                params![fid],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()
            .map_err(|e| e.to_string())?;
        let (inv_id, scope_json) =
            row.ok_or_else(|| format!("Constatation introuvable : {fid}."))?;
        let parsed: Value = serde_json::from_str(&scope_json).unwrap_or(Value::Null);
        (inv_id, parsed)
    } else {
        // Reuse latest open investigation for this conversation when no explicit objective is supplied.
        let reusable: Option<(String, String)> = if input
            .objective_fr
            .as_deref()
            .is_none_or(|s| s.trim().is_empty())
        {
            conn.query_row(
                "SELECT id, scope_json FROM investigation
                 WHERE conversation_id = ?1 AND status = 'ouverte'
                 ORDER BY updated_at DESC LIMIT 1",
                params![conversation_id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()
            .map_err(|e| e.to_string())?
        } else {
            None
        };

        if let Some((inv_id, scope_json)) = reusable {
            let parsed: Value = serde_json::from_str(&scope_json).unwrap_or(Value::Null);
            (inv_id, parsed)
        } else {
            let new_inv_id = format!("inv_{}", Uuid::new_v4().simple());
            let objective = input
                .objective_fr
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or("Investigation opérationnelle");
            let scope_json = serde_json::to_string(scope).map_err(|e| e.to_string())?;
            conn.execute(
                "INSERT INTO investigation (id, conversation_id, objective_fr, scope_json, status, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, 'ouverte', ?5, ?5)",
                params![new_inv_id, conversation_id, objective, scope_json, now],
            )
            .map_err(|e| e.to_string())?;
            (new_inv_id, scope.clone())
        }
    };

    // Validate every supplied evidence resultId exists and matches scope (unless comparison).
    for result_id in &input.evidence {
        verify_evidence_scope_compatible(conn, &inv_scope, result_id)?;
    }

    // Update existing finding by appending a finding_event and preserving statement_fr.
    if let Some(finding_id) = input.finding_id.as_deref().filter(|s| !s.trim().is_empty()) {
        let existing: Option<(String, String, String, String)> = conn
            .query_row(
                "SELECT investigation_id, kind, status, evidence_json
                 FROM finding WHERE id = ?1",
                params![finding_id],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
            )
            .optional()
            .map_err(|e| e.to_string())?;

        let (existing_inv_id, existing_kind, from_status, existing_evidence_json) =
            existing.ok_or_else(|| format!("Constatation introuvable : {finding_id}."))?;

        if existing_kind == "hypothese" && status == "etabli" {
            return Err(
                "Une hypothèse ne peut pas être marquée « etabli » ; enregistrez un constat appuyé sur des preuves."
                    .into(),
            );
        }

        let mut merged_evidence: Vec<String> =
            serde_json::from_str(&existing_evidence_json).unwrap_or_default();
        for r in &input.evidence {
            if !merged_evidence.contains(r) {
                merged_evidence.push(r.clone());
            }
        }
        if existing_kind == "constat" && merged_evidence.is_empty() {
            return Err(
                "Un constat exige au moins un résultat vérifié comme preuve (evidence).".into(),
            );
        }

        let event_id = format!("fev_{}", Uuid::new_v4().simple());
        let event_evidence_json =
            serde_json::to_string(&input.evidence).map_err(|e| e.to_string())?;
        let merged_evidence_json =
            serde_json::to_string(&merged_evidence).map_err(|e| e.to_string())?;

        conn.execute_batch("BEGIN IMMEDIATE;")
            .map_err(|e| e.to_string())?;
        let tx_res = (|| -> Result<(), String> {
            conn.execute(
                "INSERT INTO finding_event (id, finding_id, from_status, to_status, reason_fr, evidence_json, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![
                    event_id,
                    finding_id,
                    from_status,
                    status,
                    input.reason_fr,
                    event_evidence_json,
                    now,
                ],
            )
            .map_err(|e| e.to_string())?;

            // Never rewrite statement_fr on status transition — preserve contradiction history.
            conn.execute(
                "UPDATE finding SET status = ?1, evidence_json = ?2 WHERE id = ?3",
                params![status, merged_evidence_json, finding_id],
            )
            .map_err(|e| e.to_string())?;

            for result_id in &input.evidence {
                add_result_ref(conn, result_id, "finding", finding_id)?;
            }

            conn.execute(
                "UPDATE investigation SET updated_at = ?1 WHERE id = ?2",
                params![now, existing_inv_id],
            )
            .map_err(|e| e.to_string())?;
            Ok(())
        })();

        match tx_res {
            Ok(()) => conn.execute_batch("COMMIT;").map_err(|e| e.to_string())?,
            Err(err) => {
                let _ = conn.execute_batch("ROLLBACK;");
                return Err(err);
            }
        }

        return Ok(RecordFindingResult {
            v: 1,
            investigation_id: existing_inv_id,
            finding_id: finding_id.to_string(),
            status: status.to_string(),
            event_id: Some(event_id),
        });
    }

    // Create a new finding.
    let statement = input.statement_fr.trim();
    if statement.is_empty() {
        return Err("L'énoncé de la constatation (statementFr) est requis.".into());
    }

    let finding_id = format!("fnd_{}", Uuid::new_v4().simple());
    let evidence_json = serde_json::to_string(&input.evidence).map_err(|e| e.to_string())?;

    conn.execute_batch("BEGIN IMMEDIATE;")
        .map_err(|e| e.to_string())?;
    let tx_res = (|| -> Result<(), String> {
        conn.execute(
            "INSERT INTO finding (id, investigation_id, kind, statement_fr, status, evidence_json, next_check_fr, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                finding_id,
                investigation_id,
                kind,
                statement,
                status,
                evidence_json,
                input.next_check_fr,
                now,
            ],
        )
        .map_err(|e| e.to_string())?;

        for result_id in &input.evidence {
            add_result_ref(conn, result_id, "finding", &finding_id)?;
        }

        conn.execute(
            "UPDATE investigation SET updated_at = ?1 WHERE id = ?2",
            params![now, investigation_id],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    })();

    match tx_res {
        Ok(()) => conn.execute_batch("COMMIT;").map_err(|e| e.to_string())?,
        Err(err) => {
            let _ = conn.execute_batch("ROLLBACK;");
            return Err(err);
        }
    }

    Ok(RecordFindingResult {
        v: 1,
        investigation_id,
        finding_id,
        status: status.to_string(),
        event_id: None,
    })
}

pub fn get_investigation_from_conn(
    conn: &Connection,
    investigation_id: &str,
) -> Result<InvestigationDetail, String> {
    let inv: Option<(String, String, String, String, String, i64, i64)> = conn
        .query_row(
            "SELECT id, conversation_id, objective_fr, scope_json, status, created_at, updated_at
             FROM investigation WHERE id = ?1",
            params![investigation_id],
            |r| {
                Ok((
                    r.get(0)?,
                    r.get(1)?,
                    r.get(2)?,
                    r.get(3)?,
                    r.get(4)?,
                    r.get(5)?,
                    r.get(6)?,
                ))
            },
        )
        .optional()
        .map_err(|e| e.to_string())?;

    let (id, conversation_id, objective_fr, scope_json, status, created_at, updated_at) =
        inv.ok_or_else(|| format!("Investigation introuvable : {investigation_id}."))?;

    let mut finding_stmt = conn
        .prepare(
            "SELECT id, investigation_id, kind, statement_fr, status, evidence_json, next_check_fr, created_at
             FROM finding WHERE investigation_id = ?1 ORDER BY created_at ASC, rowid ASC",
        )
        .map_err(|e| e.to_string())?;

    let finding_rows = finding_stmt
        .query_map(params![investigation_id], |r| {
            let evidence_json: String = r.get(5)?;
            Ok(FindingWithEvents {
                id: r.get(0)?,
                investigation_id: r.get(1)?,
                kind: r.get(2)?,
                statement_fr: r.get(3)?,
                status: r.get(4)?,
                evidence: serde_json::from_str(&evidence_json).unwrap_or_default(),
                next_check_fr: r.get(6)?,
                created_at: r.get(7)?,
                events: Vec::new(),
            })
        })
        .map_err(|e| e.to_string())?;

    let mut findings: Vec<FindingWithEvents> = finding_rows.filter_map(Result::ok).collect();

    let mut event_stmt = conn
        .prepare(
            "SELECT id, finding_id, from_status, to_status, reason_fr, evidence_json, created_at
             FROM finding_event WHERE finding_id = ?1 ORDER BY created_at ASC, rowid ASC",
        )
        .map_err(|e| e.to_string())?;

    for finding in &mut findings {
        let ev_rows = event_stmt
            .query_map(params![finding.id], |r| {
                let evidence_json: String = r.get(5)?;
                Ok(FindingEventRecord {
                    id: r.get(0)?,
                    finding_id: r.get(1)?,
                    from_status: r.get(2)?,
                    to_status: r.get(3)?,
                    reason_fr: r.get(4)?,
                    evidence: serde_json::from_str(&evidence_json).unwrap_or_default(),
                    created_at: r.get(6)?,
                })
            })
            .map_err(|e| e.to_string())?;
        finding.events = ev_rows.filter_map(Result::ok).collect();
    }

    Ok(InvestigationDetail {
        v: 1,
        id,
        conversation_id,
        objective_fr,
        scope: serde_json::from_str(&scope_json).unwrap_or(Value::Null),
        status,
        created_at,
        updated_at,
        findings,
    })
}

#[tauri::command]
pub fn investigation_get(
    input: InvestigationGetInput,
    state: State<'_, AppState>,
) -> Result<InvestigationDetail, String> {
    state.ensure_unlocked()?;
    let conn = open_chat_db(&state.databases_dir)?;
    get_investigation_from_conn(&conn, &input.investigation_id)
}

// ============================================================================
// Slice 5 — Operations Briefs & Actions
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct ProposeBriefActionInput {
    pub text_fr: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct ProposeBriefInput {
    #[serde(default)]
    pub brief_id: Option<String>,
    #[serde(default)]
    pub title_fr: Option<String>,
    #[serde(default)]
    pub expected_revision: Option<i64>,
    pub sections: Value,
    #[serde(default)]
    pub actions: Vec<ProposeBriefActionInput>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct ProposeBriefResult {
    pub v: u32,
    pub brief_id: String,
    #[serde(default)]
    #[serde(skip_serializing_if = "Option::is_none")]
    pub revision: Option<i64>,
    #[serde(default)]
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pending_proposal_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct OperationsBriefSummary {
    pub id: String,
    pub conversation_id: Option<String>,
    pub title_fr: String,
    pub revision: i64,
    pub has_pending_proposal: bool,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct BriefActionRecord {
    pub id: String,
    pub brief_id: String,
    pub text_fr: String,
    pub owner_label: Option<String>,
    pub status: String,
    pub revision: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct OperationsBriefDetail {
    pub v: u32,
    pub id: String,
    pub conversation_id: Option<String>,
    pub title_fr: String,
    pub revision: i64,
    pub content: Value,
    pub pending_proposal: Option<Value>,
    pub actions: Vec<BriefActionRecord>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct BriefGetInput {
    pub brief_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct BriefSaveRevisionInput {
    pub brief_id: String,
    pub expected_revision: i64,
    pub content: Value,
    #[serde(default)]
    pub title_fr: Option<String>,
    #[serde(default)]
    pub clear_pending_proposal: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct BriefSaveRevisionResult {
    pub v: u32,
    pub brief_id: String,
    pub revision: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct BriefActionUpdateInput {
    pub action_id: String,
    pub expected_revision: i64,
    #[serde(default)]
    pub owner_label: Option<String>,
    #[serde(default)]
    pub status: Option<String>,
    #[serde(default)]
    pub text_fr: Option<String>,
}

fn extract_brief_result_ids(sections_or_content: &Value) -> Vec<String> {
    let mut ids = Vec::new();
    let mut seen = HashSet::new();

    let candidates = [
        sections_or_content.get("faitsVerifies"),
        sections_or_content
            .get("sections")
            .and_then(|s| s.get("faitsVerifies")),
    ];

    for arr_opt in candidates {
        if let Some(items) = arr_opt.and_then(Value::as_array) {
            for item in items {
                if let Some(rid) = item
                    .get("resultId")
                    .and_then(Value::as_str)
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                {
                    if seen.insert(rid.to_string()) {
                        ids.push(rid.to_string());
                    }
                }
            }
        }
    }
    ids
}

fn ensure_analysis_results_exist(conn: &Connection, result_ids: &[String]) -> Result<(), String> {
    for rid in result_ids {
        let exists: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM analysis_result WHERE id = ?1",
                params![rid],
                |r| r.get(0),
            )
            .map_err(|e| e.to_string())?;
        if exists == 0 {
            return Err(format!("Résultat vérifié introuvable : {rid}."));
        }
    }
    Ok(())
}

pub fn propose_brief_in_db(
    conn: &Connection,
    conversation_id: Option<&str>,
    input: &ProposeBriefInput,
) -> Result<ProposeBriefResult, String> {
    ensure_chat_db_writable(conn)?;
    let result_ids = extract_brief_result_ids(&input.sections);
    ensure_analysis_results_exist(conn, &result_ids)?;
    let now = Utc::now().timestamp_millis();

    // Update existing brief if brief_id is supplied.
    if let Some(brief_id) = input.brief_id.as_deref().filter(|s| !s.trim().is_empty()) {
        conn.execute_batch("BEGIN IMMEDIATE;")
            .map_err(|e| e.to_string())?;
        let tx_res = (|| -> Result<ProposeBriefResult, String> {
            let current: Option<(i64, String)> = conn
                .query_row(
                    "SELECT revision, title_fr FROM operations_brief WHERE id = ?1",
                    params![brief_id],
                    |r| Ok((r.get(0)?, r.get(1)?)),
                )
                .optional()
                .map_err(|e| e.to_string())?;
            let (current_revision, existing_title) =
                current.ok_or_else(|| format!("Note opérationnelle introuvable : {brief_id}."))?;

            // Register independent 'brief' references for all referenced verified results.
            for rid in &result_ids {
                add_result_ref(conn, rid, "brief", brief_id)?;
            }

            let revision_matches = input
                .expected_revision
                .is_some_and(|exp| exp == current_revision);

            if !revision_matches {
                let pending_id = format!("prop_{}", Uuid::new_v4().simple());
                let pending_payload = json!({
                    "id": pending_id,
                    "expectedRevision": input.expected_revision,
                    "baseRevision": current_revision,
                    "sections": input.sections,
                    "actions": input.actions,
                    "createdAt": now,
                });
                let pending_json =
                    serde_json::to_string(&pending_payload).map_err(|e| e.to_string())?;
                conn.execute(
                    "UPDATE operations_brief
                     SET pending_proposal_json = ?1, updated_at = ?2
                     WHERE id = ?3",
                    params![pending_json, now, brief_id],
                )
                .map_err(|e| e.to_string())?;

                return Ok(ProposeBriefResult {
                    v: 1,
                    brief_id: brief_id.to_string(),
                    revision: None,
                    pending_proposal_id: Some(pending_id),
                });
            }

            let next_revision = current_revision + 1;
            let title = input
                .title_fr
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or(&existing_title);
            let content_json = serde_json::to_string(&input.sections).map_err(|e| e.to_string())?;
            conn.execute(
                "UPDATE operations_brief
                 SET title_fr = ?1, revision = ?2, content_json = ?3, updated_at = ?4
                 WHERE id = ?5",
                params![title, next_revision, content_json, now, brief_id],
            )
            .map_err(|e| e.to_string())?;

            // Never overwrite existing action status or owner_label; only insert genuinely new action texts.
            let mut existing_texts = HashSet::new();
            {
                let mut stmt = conn
                    .prepare("SELECT text_fr FROM brief_action WHERE brief_id = ?1")
                    .map_err(|e| e.to_string())?;
                let rows = stmt
                    .query_map(params![brief_id], |r| r.get::<_, String>(0))
                    .map_err(|e| e.to_string())?;
                for row in rows.flatten() {
                    existing_texts.insert(row.trim().to_lowercase());
                }
            }

            for action in &input.actions {
                let text = action.text_fr.trim();
                if text.is_empty() {
                    continue;
                }
                if existing_texts.insert(text.to_lowercase()) {
                    let action_id = format!("act_{}", Uuid::new_v4().simple());
                    conn.execute(
                        "INSERT INTO brief_action (id, brief_id, text_fr, owner_label, status, revision, updated_at)
                         VALUES (?1, ?2, ?3, NULL, 'a-faire', 1, ?4)",
                        params![action_id, brief_id, text, now],
                    )
                    .map_err(|e| e.to_string())?;
                }
            }

            Ok(ProposeBriefResult {
                v: 1,
                brief_id: brief_id.to_string(),
                revision: Some(next_revision),
                pending_proposal_id: None,
            })
        })();

        return match tx_res {
            Ok(res) => {
                conn.execute_batch("COMMIT;").map_err(|e| e.to_string())?;
                Ok(res)
            }
            Err(err) => {
                let _ = conn.execute_batch("ROLLBACK;");
                Err(err)
            }
        };
    }

    // Create a brand new brief.
    let brief_id = format!("brf_{}", Uuid::new_v4().simple());
    let title = input
        .title_fr
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("Note opérationnelle");
    let content_json = serde_json::to_string(&input.sections).map_err(|e| e.to_string())?;

    conn.execute_batch("BEGIN IMMEDIATE;")
        .map_err(|e| e.to_string())?;
    let tx_res = (|| -> Result<(), String> {
        conn.execute(
            "INSERT INTO operations_brief (id, conversation_id, title_fr, revision, content_json, pending_proposal_json, created_at, updated_at)
             VALUES (?1, ?2, ?3, 1, ?4, NULL, ?5, ?5)",
            params![brief_id, conversation_id, title, content_json, now],
        )
        .map_err(|e| e.to_string())?;

        for action in &input.actions {
            let text = action.text_fr.trim();
            if text.is_empty() {
                continue;
            }
            let action_id = format!("act_{}", Uuid::new_v4().simple());
            conn.execute(
                "INSERT INTO brief_action (id, brief_id, text_fr, owner_label, status, revision, updated_at)
                 VALUES (?1, ?2, ?3, NULL, 'a-faire', 1, ?4)",
                params![action_id, brief_id, text, now],
            )
            .map_err(|e| e.to_string())?;
        }

        for rid in &result_ids {
            add_result_ref(conn, rid, "brief", &brief_id)?;
        }
        Ok(())
    })();

    match tx_res {
        Ok(()) => conn.execute_batch("COMMIT;").map_err(|e| e.to_string())?,
        Err(err) => {
            let _ = conn.execute_batch("ROLLBACK;");
            return Err(err);
        }
    }

    Ok(ProposeBriefResult {
        v: 1,
        brief_id,
        revision: Some(1),
        pending_proposal_id: None,
    })
}

pub fn list_briefs_from_conn(conn: &Connection) -> Result<Vec<OperationsBriefSummary>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, conversation_id, title_fr, revision, pending_proposal_json, created_at, updated_at
             FROM operations_brief ORDER BY updated_at DESC",
        )
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |r| {
            let pending: Option<String> = r.get(4)?;
            Ok(OperationsBriefSummary {
                id: r.get(0)?,
                conversation_id: r.get(1)?,
                title_fr: r.get(2)?,
                revision: r.get(3)?,
                has_pending_proposal: pending.is_some(),
                created_at: r.get(5)?,
                updated_at: r.get(6)?,
            })
        })
        .map_err(|e| e.to_string())?;
    Ok(rows.filter_map(Result::ok).collect())
}

pub fn get_brief_from_conn(
    conn: &Connection,
    brief_id: &str,
) -> Result<OperationsBriefDetail, String> {
    type BriefRow = (
        String,
        Option<String>,
        String,
        i64,
        String,
        Option<String>,
        i64,
        i64,
    );
    let row: Option<BriefRow> = conn
        .query_row(
            "SELECT id, conversation_id, title_fr, revision, content_json, pending_proposal_json, created_at, updated_at
             FROM operations_brief WHERE id = ?1",
            params![brief_id],
            |r| {
                Ok((
                    r.get(0)?,
                    r.get(1)?,
                    r.get(2)?,
                    r.get(3)?,
                    r.get(4)?,
                    r.get(5)?,
                    r.get(6)?,
                    r.get(7)?,
                ))
            },
        )
        .optional()
        .map_err(|e| e.to_string())?;

    let (
        id,
        conversation_id,
        title_fr,
        revision,
        content_json,
        pending_json,
        created_at,
        updated_at,
    ) = row.ok_or_else(|| format!("Note opérationnelle introuvable : {brief_id}."))?;

    let mut stmt = conn
        .prepare(
            "SELECT id, brief_id, text_fr, owner_label, status, revision, updated_at
             FROM brief_action WHERE brief_id = ?1 ORDER BY rowid ASC",
        )
        .map_err(|e| e.to_string())?;
    let actions: Vec<BriefActionRecord> = stmt
        .query_map(params![brief_id], |r| {
            Ok(BriefActionRecord {
                id: r.get(0)?,
                brief_id: r.get(1)?,
                text_fr: r.get(2)?,
                owner_label: r.get(3)?,
                status: r.get(4)?,
                revision: r.get(5)?,
                updated_at: r.get(6)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(Result::ok)
        .collect();

    Ok(OperationsBriefDetail {
        v: 1,
        id,
        conversation_id,
        title_fr,
        revision,
        content: serde_json::from_str(&content_json).unwrap_or(Value::Null),
        pending_proposal: pending_json.and_then(|s| serde_json::from_str(&s).ok()),
        actions,
        created_at,
        updated_at,
    })
}

pub fn save_brief_revision_in_conn(
    conn: &Connection,
    input: &BriefSaveRevisionInput,
) -> Result<BriefSaveRevisionResult, String> {
    ensure_chat_db_writable(conn)?;
    let result_ids = extract_brief_result_ids(&input.content);
    ensure_analysis_results_exist(conn, &result_ids)?;
    let now = Utc::now().timestamp_millis();

    conn.execute_batch("BEGIN IMMEDIATE;")
        .map_err(|e| e.to_string())?;
    let tx_res = (|| -> Result<i64, String> {
        let current: Option<(i64, String)> = conn
            .query_row(
                "SELECT revision, title_fr FROM operations_brief WHERE id = ?1",
                params![input.brief_id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()
            .map_err(|e| e.to_string())?;

        let (current_revision, existing_title) = current
            .ok_or_else(|| format!("Note opérationnelle introuvable : {}.", input.brief_id))?;

        if current_revision != input.expected_revision {
            return Err(format!(
                "Conflit de révision (revision-conflict) : révision attendue {}, révision actuelle {}.",
                input.expected_revision, current_revision
            ));
        }

        let next_revision = current_revision + 1;
        let title = input
            .title_fr
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or(&existing_title);
        let content_json = serde_json::to_string(&input.content).map_err(|e| e.to_string())?;

        if input.clear_pending_proposal.unwrap_or(false) {
            conn.execute(
                "UPDATE operations_brief
                 SET title_fr = ?1, revision = ?2, content_json = ?3, pending_proposal_json = NULL, updated_at = ?4
                 WHERE id = ?5",
                params![title, next_revision, content_json, now, input.brief_id],
            )
            .map_err(|e| e.to_string())?;
        } else {
            conn.execute(
                "UPDATE operations_brief
                 SET title_fr = ?1, revision = ?2, content_json = ?3, updated_at = ?4
                 WHERE id = ?5",
                params![title, next_revision, content_json, now, input.brief_id],
            )
            .map_err(|e| e.to_string())?;
        }

        for rid in &result_ids {
            add_result_ref(conn, rid, "brief", &input.brief_id)?;
        }

        Ok(next_revision)
    })();

    let revision = match tx_res {
        Ok(rev) => {
            conn.execute_batch("COMMIT;").map_err(|e| e.to_string())?;
            rev
        }
        Err(err) => {
            let _ = conn.execute_batch("ROLLBACK;");
            return Err(err);
        }
    };

    Ok(BriefSaveRevisionResult {
        v: 1,
        brief_id: input.brief_id.clone(),
        revision,
    })
}

pub fn update_brief_action_in_conn(
    conn: &Connection,
    input: &BriefActionUpdateInput,
) -> Result<BriefActionRecord, String> {
    ensure_chat_db_writable(conn)?;
    if let Some(ref st) = input.status {
        if !matches!(st.as_str(), "a-faire" | "en-cours" | "fait") {
            return Err(format!(
                "Statut d'action invalide : « {st} ». Valeurs autorisées : a-faire, en-cours, fait."
            ));
        }
    }

    let now = Utc::now().timestamp_millis();
    conn.execute_batch("BEGIN IMMEDIATE;")
        .map_err(|e| e.to_string())?;
    let tx_res = (|| -> Result<BriefActionRecord, String> {
        let existing: Option<BriefActionRecord> = conn
            .query_row(
                "SELECT id, brief_id, text_fr, owner_label, status, revision, updated_at
                 FROM brief_action WHERE id = ?1",
                params![input.action_id],
                |r| {
                    Ok(BriefActionRecord {
                        id: r.get(0)?,
                        brief_id: r.get(1)?,
                        text_fr: r.get(2)?,
                        owner_label: r.get(3)?,
                        status: r.get(4)?,
                        revision: r.get(5)?,
                        updated_at: r.get(6)?,
                    })
                },
            )
            .optional()
            .map_err(|e| e.to_string())?;

        let mut action =
            existing.ok_or_else(|| format!("Action introuvable : {}.", input.action_id))?;

        if action.revision != input.expected_revision {
            return Err(format!(
                "Conflit de révision (revision-conflict) : révision attendue {}, révision actuelle {}.",
                input.expected_revision, action.revision
            ));
        }

        if let Some(ref owner) = input.owner_label {
            let trimmed = owner.trim();
            action.owner_label = if trimmed.is_empty() {
                None
            } else {
                Some(trimmed.to_string())
            };
        }
        if let Some(ref st) = input.status {
            action.status.clone_from(st);
        }
        if let Some(ref text) = input.text_fr {
            let trimmed = text.trim();
            if !trimmed.is_empty() {
                action.text_fr = trimmed.to_string();
            }
        }
        action.revision += 1;
        action.updated_at = now;

        conn.execute(
            "UPDATE brief_action
             SET text_fr = ?1, owner_label = ?2, status = ?3, revision = ?4, updated_at = ?5
             WHERE id = ?6",
            params![
                action.text_fr,
                action.owner_label,
                action.status,
                action.revision,
                action.updated_at,
                action.id,
            ],
        )
        .map_err(|e| e.to_string())?;

        Ok(action)
    })();

    match tx_res {
        Ok(record) => {
            conn.execute_batch("COMMIT;").map_err(|e| e.to_string())?;
            Ok(record)
        }
        Err(err) => {
            let _ = conn.execute_batch("ROLLBACK;");
            Err(err)
        }
    }
}

#[tauri::command]
pub fn brief_list(state: State<'_, AppState>) -> Result<Vec<OperationsBriefSummary>, String> {
    state.ensure_unlocked()?;
    let conn = open_chat_db(&state.databases_dir)?;
    list_briefs_from_conn(&conn)
}

#[tauri::command]
pub fn brief_get(
    input: BriefGetInput,
    state: State<'_, AppState>,
) -> Result<OperationsBriefDetail, String> {
    state.ensure_unlocked()?;
    let conn = open_chat_db(&state.databases_dir)?;
    get_brief_from_conn(&conn, &input.brief_id)
}

#[tauri::command]
pub fn brief_save_revision(
    input: BriefSaveRevisionInput,
    state: State<'_, AppState>,
) -> Result<BriefSaveRevisionResult, String> {
    state.ensure_unlocked()?;
    let conn = open_chat_db(&state.databases_dir)?;
    save_brief_revision_in_conn(&conn, &input)
}

#[tauri::command]
pub fn brief_action_update(
    input: BriefActionUpdateInput,
    state: State<'_, AppState>,
) -> Result<BriefActionRecord, String> {
    state.ensure_unlocked()?;
    let conn = open_chat_db(&state.databases_dir)?;
    update_brief_action_in_conn(&conn, &input)
}

// ============================================================================
// Slice 6 — Source Families, Saved Analyses & Refresh Runs
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct SourceFamilyBindInput {
    pub dataset_id: String,
    pub generation: String,
    #[serde(default)]
    pub source_family_id: Option<String>,
    #[serde(default)]
    pub create_label_fr: Option<String>,
    #[serde(default)]
    pub create: Option<String>,
    #[serde(default)]
    pub schema_fingerprint: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct SourceFamilyBindResult {
    pub v: u32,
    pub source_family_id: String,
    pub compatible: bool,
    #[serde(default)]
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reason_fr: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct SavedAnalysisCreateInput {
    pub title_fr: String,
    pub source_family_id: String,
    pub period_rule: String,
    #[serde(default)]
    pub from_result_ids: Vec<String>,
    #[serde(default)]
    pub refresh_enabled: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct SavedAnalysisSetRefreshInput {
    pub id: String,
    pub enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct SavedAnalysisRecord {
    pub v: u32,
    pub id: String,
    pub title_fr: String,
    pub source_family_id: String,
    pub period_rule: String,
    pub result_ids: Vec<String>,
    pub refresh_enabled: bool,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct RefreshOnImportCommittedInput {
    pub dataset_id: String,
    pub generation: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct RefreshOnImportCommittedResult {
    pub v: u32,
    pub run_ids: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct RefreshRunListInput {
    pub saved_analysis_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct RefreshRunCancelInput {
    pub run_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct RefreshRunRecord {
    pub v: u32,
    pub id: String,
    pub saved_analysis_id: String,
    pub target_dataset_id: String,
    pub target_generation: String,
    pub status: String,
    pub diff: Option<Value>,
    pub new_result_ids: Vec<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct RefreshAdoptTarget {
    #[serde(default)]
    pub brief_id: Option<String>,
    #[serde(default)]
    pub pin_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct RefreshAdoptInput {
    pub run_id: String,
    pub target: RefreshAdoptTarget,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct RefreshAdoptResult {
    pub v: u32,
    #[serde(default)]
    #[serde(skip_serializing_if = "Option::is_none")]
    pub brief_id: Option<String>,
    #[serde(default)]
    #[serde(skip_serializing_if = "Option::is_none")]
    pub revision: Option<i64>,
    #[serde(default)]
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pin_id: Option<String>,
}

pub fn bind_source_family_in_conn(
    conn: &Connection,
    input: &SourceFamilyBindInput,
    resolved_schema_fingerprint: &str,
) -> Result<SourceFamilyBindResult, String> {
    ensure_chat_db_writable(conn)?;
    if input.dataset_id.trim().is_empty() || input.generation.trim().is_empty() {
        return Err("datasetId et generation sont requis pour lier une famille de sources.".into());
    }
    if resolved_schema_fingerprint.trim().is_empty() {
        return Err("Empreinte de schéma introuvable pour ce jeu de données.".into());
    }

    let now = Utc::now().timestamp_millis();
    let create_label = input
        .create_label_fr
        .as_deref()
        .or(input.create.as_deref())
        .map(str::trim)
        .filter(|s| !s.is_empty());

    conn.execute_batch("BEGIN IMMEDIATE;")
        .map_err(|e| e.to_string())?;
    let tx_res = (|| -> Result<SourceFamilyBindResult, String> {
        if let Some(family_id) = input
            .source_family_id
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            let expected_fp: Option<String> = conn
                .query_row(
                    "SELECT schema_fingerprint FROM source_family WHERE id = ?1",
                    params![family_id],
                    |r| r.get(0),
                )
                .optional()
                .map_err(|e| e.to_string())?;

            let expected_fp = expected_fp
                .ok_or_else(|| format!("Famille de sources introuvable : {family_id}."))?;
            let compatible = expected_fp == resolved_schema_fingerprint;
            let reason_fr = if compatible {
                None
            } else {
                Some("Le schéma du jeu de données importé diffère de la famille de sources attendue.".to_string())
            };

            conn.execute(
                "INSERT OR REPLACE INTO source_family_binding (dataset_id, generation, source_family_id, compatible, bound_at)
                 VALUES (?1, ?2, ?3, ?4, ?5)",
                params![
                    input.dataset_id,
                    input.generation,
                    family_id,
                    i64::from(compatible),
                    now,
                ],
            )
            .map_err(|e| e.to_string())?;

            Ok(SourceFamilyBindResult {
                v: 1,
                source_family_id: family_id.to_string(),
                compatible,
                reason_fr,
            })
        } else if let Some(label_fr) = create_label {
            let family_id = format!("sf_{}", Uuid::new_v4().simple());
            conn.execute(
                "INSERT INTO source_family (id, label_fr, schema_fingerprint, created_at)
                 VALUES (?1, ?2, ?3, ?4)",
                params![family_id, label_fr, resolved_schema_fingerprint, now],
            )
            .map_err(|e| e.to_string())?;

            conn.execute(
                "INSERT OR REPLACE INTO source_family_binding (dataset_id, generation, source_family_id, compatible, bound_at)
                 VALUES (?1, ?2, ?3, 1, ?4)",
                params![input.dataset_id, input.generation, family_id, now],
            )
            .map_err(|e| e.to_string())?;

            Ok(SourceFamilyBindResult {
                v: 1,
                source_family_id: family_id,
                compatible: true,
                reason_fr: None,
            })
        } else {
            Err("Indiquez soit sourceFamilyId, soit create / createLabelFr pour créer une famille de sources.".into())
        }
    })();

    match tx_res {
        Ok(res) => {
            conn.execute_batch("COMMIT;").map_err(|e| e.to_string())?;
            Ok(res)
        }
        Err(err) => {
            let _ = conn.execute_batch("ROLLBACK;");
            Err(err)
        }
    }
}

pub fn create_saved_analysis_in_conn(
    conn: &Connection,
    input: &SavedAnalysisCreateInput,
) -> Result<SavedAnalysisRecord, String> {
    ensure_chat_db_writable(conn)?;
    let title = input.title_fr.trim();
    if title.is_empty() {
        return Err("Le titre de l'analyse sauvegardée (titleFr) est requis.".into());
    }
    let family_exists: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM source_family WHERE id = ?1",
            params![input.source_family_id],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    if family_exists == 0 {
        return Err(format!(
            "Famille de sources introuvable : {}.",
            input.source_family_id
        ));
    }

    let id = format!("sa_{}", Uuid::new_v4().simple());
    let now = Utc::now().timestamp_millis();
    let refresh_enabled = input.refresh_enabled.unwrap_or(true);
    let result_ids_json =
        serde_json::to_string(&input.from_result_ids).map_err(|e| e.to_string())?;

    conn.execute(
        "INSERT INTO saved_analysis (id, title_fr, source_family_id, period_rule, result_ids_json, refresh_enabled, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7)",
        params![
            id,
            title,
            input.source_family_id,
            input.period_rule,
            result_ids_json,
            i64::from(refresh_enabled),
            now,
        ],
    )
    .map_err(|e| e.to_string())?;

    Ok(SavedAnalysisRecord {
        v: 1,
        id,
        title_fr: title.to_string(),
        source_family_id: input.source_family_id.clone(),
        period_rule: input.period_rule.clone(),
        result_ids: input.from_result_ids.clone(),
        refresh_enabled,
        created_at: now,
        updated_at: now,
    })
}

pub fn set_saved_analysis_refresh_in_conn(
    conn: &Connection,
    input: &SavedAnalysisSetRefreshInput,
) -> Result<SavedAnalysisRecord, String> {
    ensure_chat_db_writable(conn)?;
    let now = Utc::now().timestamp_millis();
    let updated = conn
        .execute(
            "UPDATE saved_analysis SET refresh_enabled = ?1, updated_at = ?2 WHERE id = ?3",
            params![i64::from(input.enabled), now, input.id],
        )
        .map_err(|e| e.to_string())?;
    if updated == 0 {
        return Err(format!("Analyse sauvegardée introuvable : {}.", input.id));
    }

    conn.query_row(
        "SELECT id, title_fr, source_family_id, period_rule, result_ids_json, refresh_enabled, created_at, updated_at
         FROM saved_analysis WHERE id = ?1",
        params![input.id],
        |r| {
            let result_ids_json: String = r.get(4)?;
            Ok(SavedAnalysisRecord {
                v: 1,
                id: r.get(0)?,
                title_fr: r.get(1)?,
                source_family_id: r.get(2)?,
                period_rule: r.get(3)?,
                result_ids: serde_json::from_str(&result_ids_json).unwrap_or_default(),
                refresh_enabled: r.get::<_, i64>(5)? != 0,
                created_at: r.get(6)?,
                updated_at: r.get(7)?,
            })
        },
    )
    .map_err(|e| e.to_string())
}

pub fn refresh_on_import_committed_in_conn(
    conn: &Connection,
    input: &RefreshOnImportCommittedInput,
) -> Result<RefreshOnImportCommittedResult, String> {
    ensure_chat_db_writable(conn)?;
    let binding: Option<(String, i64)> = conn
        .query_row(
            "SELECT source_family_id, compatible
             FROM source_family_binding
             WHERE dataset_id = ?1 AND generation = ?2",
            params![input.dataset_id, input.generation],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()
        .map_err(|e| e.to_string())?;

    let Some((source_family_id, compatible_flag)) = binding else {
        // Explicit binding only — never infer source family.
        return Ok(RefreshOnImportCommittedResult {
            v: 1,
            run_ids: Vec::new(),
        });
    };

    let compatible = compatible_flag != 0;
    let now = Utc::now().timestamp_millis();

    conn.execute_batch("BEGIN IMMEDIATE;")
        .map_err(|e| e.to_string())?;
    let tx_res = (|| -> Result<Vec<String>, String> {
        let mut stmt = conn
            .prepare(
                "SELECT id FROM saved_analysis
                 WHERE source_family_id = ?1 AND refresh_enabled = 1
                 ORDER BY created_at ASC",
            )
            .map_err(|e| e.to_string())?;
        let analysis_ids: Vec<String> = stmt
            .query_map(params![source_family_id], |r| r.get(0))
            .map_err(|e| e.to_string())?
            .filter_map(Result::ok)
            .collect();

        let mut run_ids = Vec::with_capacity(analysis_ids.len());
        for saved_analysis_id in analysis_ids {
            // Idempotent via UNIQUE (saved_analysis_id, target_generation).
            let existing_run_id: Option<String> = conn
                .query_row(
                    "SELECT id FROM refresh_run
                     WHERE saved_analysis_id = ?1 AND target_generation = ?2",
                    params![saved_analysis_id, input.generation],
                    |r| r.get(0),
                )
                .optional()
                .map_err(|e| e.to_string())?;

            if let Some(existing_id) = existing_run_id {
                run_ids.push(existing_id);
                continue;
            }

            let new_run_id = format!("rr_{}", Uuid::new_v4().simple());
            let status = if compatible {
                "en-attente"
            } else {
                "incompatible"
            };
            let diff_json = if compatible {
                None
            } else {
                Some(
                    json!({
                        "reasonFr": "Le schéma du jeu de données importé est incompatible avec la famille de sources."
                    })
                    .to_string(),
                )
            };

            conn.execute(
                "INSERT OR IGNORE INTO refresh_run (
                     id, saved_analysis_id, target_dataset_id, target_generation,
                     status, diff_json, new_result_ids_json, created_at, updated_at
                 ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, '[]', ?7, ?7)",
                params![
                    new_run_id,
                    saved_analysis_id,
                    input.dataset_id,
                    input.generation,
                    status,
                    diff_json,
                    now,
                ],
            )
            .map_err(|e| e.to_string())?;

            let resolved_id: String = conn
                .query_row(
                    "SELECT id FROM refresh_run
                     WHERE saved_analysis_id = ?1 AND target_generation = ?2",
                    params![saved_analysis_id, input.generation],
                    |r| r.get(0),
                )
                .map_err(|e| e.to_string())?;
            run_ids.push(resolved_id);
        }

        Ok(run_ids)
    })();

    let run_ids = match tx_res {
        Ok(ids) => {
            conn.execute_batch("COMMIT;").map_err(|e| e.to_string())?;
            ids
        }
        Err(err) => {
            let _ = conn.execute_batch("ROLLBACK;");
            return Err(err);
        }
    };

    Ok(RefreshOnImportCommittedResult { v: 1, run_ids })
}

fn row_to_refresh_run(r: &rusqlite::Row<'_>) -> rusqlite::Result<RefreshRunRecord> {
    let diff_json: Option<String> = r.get(5)?;
    let new_ids_json: String = r.get(6)?;
    Ok(RefreshRunRecord {
        v: 1,
        id: r.get(0)?,
        saved_analysis_id: r.get(1)?,
        target_dataset_id: r.get(2)?,
        target_generation: r.get(3)?,
        status: r.get(4)?,
        diff: diff_json.and_then(|s| serde_json::from_str(&s).ok()),
        new_result_ids: serde_json::from_str(&new_ids_json).unwrap_or_default(),
        created_at: r.get(7)?,
        updated_at: r.get(8)?,
    })
}

pub fn list_refresh_runs_from_conn(
    conn: &Connection,
    saved_analysis_id: &str,
) -> Result<Vec<RefreshRunRecord>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, saved_analysis_id, target_dataset_id, target_generation, status, diff_json, new_result_ids_json, created_at, updated_at
             FROM refresh_run WHERE saved_analysis_id = ?1 ORDER BY created_at DESC, rowid DESC",
        )
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(params![saved_analysis_id], row_to_refresh_run)
        .map_err(|e| e.to_string())?;
    Ok(rows.filter_map(Result::ok).collect())
}

pub fn cancel_refresh_run_in_conn(
    conn: &Connection,
    run_id: &str,
) -> Result<RefreshRunRecord, String> {
    ensure_chat_db_writable(conn)?;
    let now = Utc::now().timestamp_millis();
    let updated = conn
        .execute(
            "UPDATE refresh_run SET status = 'annule', updated_at = ?1 WHERE id = ?2",
            params![now, run_id],
        )
        .map_err(|e| e.to_string())?;
    if updated == 0 {
        return Err(format!(
            "Exécution de rafraîchissement introuvable : {run_id}."
        ));
    }
    conn.query_row(
        "SELECT id, saved_analysis_id, target_dataset_id, target_generation, status, diff_json, new_result_ids_json, created_at, updated_at
         FROM refresh_run WHERE id = ?1",
        params![run_id],
        row_to_refresh_run,
    )
    .map_err(|e| e.to_string())
}

pub fn adopt_refresh_run_in_conn(
    conn: &Connection,
    input: &RefreshAdoptInput,
) -> Result<RefreshAdoptResult, String> {
    ensure_chat_db_writable(conn)?;
    let run: Option<RefreshRunRecord> = conn
        .query_row(
            "SELECT id, saved_analysis_id, target_dataset_id, target_generation, status, diff_json, new_result_ids_json, created_at, updated_at
             FROM refresh_run WHERE id = ?1",
            params![input.run_id],
            row_to_refresh_run,
        )
        .optional()
        .map_err(|e| e.to_string())?;

    let run = run.ok_or_else(|| {
        format!(
            "Exécution de rafraîchissement introuvable : {}.",
            input.run_id
        )
    })?;

    if matches!(run.status.as_str(), "annule" | "incompatible") {
        return Err(format!(
            "Impossible d'adopter une exécution au statut « {} ».",
            run.status
        ));
    }

    ensure_analysis_results_exist(conn, &run.new_result_ids)?;
    let now = Utc::now().timestamp_millis();

    if let Some(brief_id) = input
        .target
        .brief_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        conn.execute_batch("BEGIN IMMEDIATE;")
            .map_err(|e| e.to_string())?;
        let tx_res = (|| -> Result<i64, String> {
            let row: Option<(i64, String)> = conn
                .query_row(
                    "SELECT revision, content_json FROM operations_brief WHERE id = ?1",
                    params![brief_id],
                    |r| Ok((r.get(0)?, r.get(1)?)),
                )
                .optional()
                .map_err(|e| e.to_string())?;
            let (current_revision, content_json) =
                row.ok_or_else(|| format!("Note opérationnelle introuvable : {brief_id}."))?;

            // Preserve all existing manual sections untouched; append adoption metadata on a new revision.
            let mut content_obj = match serde_json::from_str::<Value>(&content_json)
                .unwrap_or_else(|_| Value::Object(Map::new()))
            {
                Value::Object(map) => map,
                other => {
                    let mut map = Map::new();
                    map.insert("previousContent".into(), other);
                    map
                }
            };

            let adoption_entry = json!({
                "runId": run.id,
                "savedAnalysisId": run.saved_analysis_id,
                "targetDatasetId": run.target_dataset_id,
                "targetGeneration": run.target_generation,
                "newResultIds": run.new_result_ids,
                "diff": run.diff,
                "adoptedAt": now,
            });

            let adoptions = content_obj
                .entry("adoptedRefreshes".to_string())
                .or_insert_with(|| Value::Array(Vec::new()));
            if let Some(arr) = adoptions.as_array_mut() {
                arr.push(adoption_entry);
            } else {
                *adoptions = Value::Array(vec![adoption_entry]);
            }

            let next_revision = current_revision + 1;
            let next_content_json =
                serde_json::to_string(&Value::Object(content_obj)).map_err(|e| e.to_string())?;

            conn.execute(
                "UPDATE operations_brief
                 SET revision = ?1, content_json = ?2, updated_at = ?3
                 WHERE id = ?4",
                params![next_revision, next_content_json, now, brief_id],
            )
            .map_err(|e| e.to_string())?;

            for rid in &run.new_result_ids {
                add_result_ref(conn, rid, "brief", brief_id)?;
            }

            Ok(next_revision)
        })();

        let revision = match tx_res {
            Ok(rev) => {
                conn.execute_batch("COMMIT;").map_err(|e| e.to_string())?;
                rev
            }
            Err(err) => {
                let _ = conn.execute_batch("ROLLBACK;");
                return Err(err);
            }
        };

        return Ok(RefreshAdoptResult {
            v: 1,
            brief_id: Some(brief_id.to_string()),
            revision: Some(revision),
            pin_id: None,
        });
    }

    if input
        .target
        .pin_id
        .as_deref()
        .map(str::trim)
        .as_ref()
        .is_some_and(|s| !s.is_empty())
    {
        // Always allocate a new pin ID so the existing pinned snapshot is never overwritten.
        let new_pin_id = format!("pin_{}", Uuid::new_v4().simple());
        conn.execute_batch("BEGIN IMMEDIATE;")
            .map_err(|e| e.to_string())?;
        let tx_res = (|| -> Result<(), String> {
            for rid in &run.new_result_ids {
                add_result_ref(conn, rid, "pin", &new_pin_id)?;
            }
            Ok(())
        })();
        match tx_res {
            Ok(()) => conn.execute_batch("COMMIT;").map_err(|e| e.to_string())?,
            Err(err) => {
                let _ = conn.execute_batch("ROLLBACK;");
                return Err(err);
            }
        }
        return Ok(RefreshAdoptResult {
            v: 1,
            brief_id: None,
            revision: None,
            pin_id: Some(new_pin_id),
        });
    }

    Err("Cible d'adoption manquante : indiquez briefId ou pinId.".into())
}

#[tauri::command]
pub fn source_family_bind(
    input: SourceFamilyBindInput,
    state: State<'_, AppState>,
) -> Result<SourceFamilyBindResult, String> {
    state.ensure_unlocked()?;
    let schema_fp = if let Some(fp) = input
        .schema_fingerprint
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        fp.to_string()
    } else {
        let duckdb = state
            .duckdb()?
            .lock()
            .map_err(|_| "DuckDB lock poisoned".to_string())?;
        duckdb
            .get_dataset_schema_fingerprint(&input.dataset_id)
            .ok_or_else(|| {
                format!(
                    "Jeu de données introuvable pour le calcul d'empreinte de schéma : {}.",
                    input.dataset_id
                )
            })?
    };
    let conn = open_chat_db(&state.databases_dir)?;
    bind_source_family_in_conn(&conn, &input, &schema_fp)
}

#[tauri::command]
pub fn saved_analysis_create(
    input: SavedAnalysisCreateInput,
    state: State<'_, AppState>,
) -> Result<SavedAnalysisRecord, String> {
    state.ensure_unlocked()?;
    let conn = open_chat_db(&state.databases_dir)?;
    create_saved_analysis_in_conn(&conn, &input)
}

#[tauri::command]
pub fn saved_analysis_set_refresh(
    input: SavedAnalysisSetRefreshInput,
    state: State<'_, AppState>,
) -> Result<SavedAnalysisRecord, String> {
    state.ensure_unlocked()?;
    let conn = open_chat_db(&state.databases_dir)?;
    set_saved_analysis_refresh_in_conn(&conn, &input)
}

#[tauri::command]
pub fn refresh_on_import_committed(
    input: RefreshOnImportCommittedInput,
    state: State<'_, AppState>,
) -> Result<RefreshOnImportCommittedResult, String> {
    state.ensure_unlocked()?;
    let conn = open_chat_db(&state.databases_dir)?;
    refresh_on_import_committed_in_conn(&conn, &input)
}

#[tauri::command]
pub fn refresh_run_list(
    input: RefreshRunListInput,
    state: State<'_, AppState>,
) -> Result<Vec<RefreshRunRecord>, String> {
    state.ensure_unlocked()?;
    let conn = open_chat_db(&state.databases_dir)?;
    list_refresh_runs_from_conn(&conn, &input.saved_analysis_id)
}

#[tauri::command]
pub fn refresh_run_cancel(
    input: RefreshRunCancelInput,
    state: State<'_, AppState>,
) -> Result<RefreshRunRecord, String> {
    state.ensure_unlocked()?;
    let conn = open_chat_db(&state.databases_dir)?;
    cancel_refresh_run_in_conn(&conn, &input.run_id)
}

#[tauri::command]
pub fn refresh_adopt(
    input: RefreshAdoptInput,
    state: State<'_, AppState>,
) -> Result<RefreshAdoptResult, String> {
    state.ensure_unlocked()?;
    let conn = open_chat_db(&state.databases_dir)?;
    adopt_refresh_run_in_conn(&conn, &input)
}

// ============================================================================
// Unit Tests
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;
    use crate::chat::{
        AnalysisResultGetInput, InsertAnalysisResultInput, delete_conversation_with_gc,
        get_analysis_result_from_conn, insert_or_reuse_analysis_result,
    };
    use crate::operations_metrics::ResultCompleteness;

    fn make_test_db() -> (std::path::PathBuf, Connection) {
        let dir = std::env::temp_dir().join(format!("dn-ops-wf-{}", Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let conn = open_chat_db(&dir).unwrap();
        (dir, conn)
    }

    fn seed_verified_result(conn: &Connection, fp: &str, scope: Value) -> String {
        insert_or_reuse_analysis_result(
            conn,
            InsertAnalysisResultInput {
                source_kind: "verified-metric".into(),
                metric_id: Some("successful-amount".into()),
                metric_variant: Some("kpi-normalized".into()),
                definition_fingerprint: Some(fp.into()),
                dimension_id: None,
                scope,
                fields: vec![],
                rows: vec![],
                row_count_total: 1,
                completeness: ResultCompleteness::default(),
                query_text: "SELECT 1".into(),
            },
        )
        .unwrap()
        .id
    }

    #[test]
    fn slice4_finding_validation_scope_check_and_contradiction_history() {
        let (dir, conn) = make_test_db();
        let scope_a = json!({
            "v": 1,
            "datasetId": "ds_1",
            "datasetGeneration": "gen_1",
            "period": { "start": "2026-12-03", "end": "2026-12-04", "timezone": "Africa/Tunis" }
        });
        let scope_other = json!({
            "v": 1,
            "datasetId": "ds_1",
            "datasetGeneration": "gen_1",
            "period": { "start": "2026-11-01", "end": "2026-11-02", "timezone": "Africa/Tunis" }
        });
        let scope_comparison = json!({
            "v": 1,
            "datasetId": "ds_1",
            "datasetGeneration": "gen_1",
            "period": { "start": "2026-12-03", "end": "2026-12-04", "timezone": "Africa/Tunis" },
            "comparison": { "rule": "previous-day" }
        });

        let r_ok = seed_verified_result(&conn, "fp_a", scope_a.clone());
        let r_other = seed_verified_result(&conn, "fp_other", scope_other);
        let r_cmp = seed_verified_result(&conn, "fp_cmp", scope_comparison);

        // 1) constat without evidence is rejected
        let err = record_finding_in_db(
            &conn,
            "conv_1",
            &scope_a,
            &RecordFindingInput {
                investigation_id: None,
                objective_fr: Some("Analyser la baisse du canal USSD".into()),
                kind: "constat".into(),
                statement_fr: "Le volume USSD a baissé de 20%.".into(),
                status: "etabli".into(),
                evidence: vec![],
                next_check_fr: None,
                finding_id: None,
                reason_fr: None,
            },
        )
        .unwrap_err();
        assert!(err.contains("preuve"));

        // 2) hypothese cannot be marked etabli
        let err = record_finding_in_db(
            &conn,
            "conv_1",
            &scope_a,
            &RecordFindingInput {
                investigation_id: None,
                objective_fr: Some("Analyser la baisse du canal USSD".into()),
                kind: "hypothese".into(),
                statement_fr: "Incident passerelle opérateur".into(),
                status: "etabli".into(),
                evidence: vec![r_ok.clone()],
                next_check_fr: Some("Vérifier les codes d'erreur".into()),
                finding_id: None,
                reason_fr: None,
            },
        )
        .unwrap_err();
        assert!(err.contains("etabli"));

        // 3) Create valid constat with matching scope evidence
        let created = record_finding_in_db(
            &conn,
            "conv_1",
            &scope_a,
            &RecordFindingInput {
                investigation_id: None,
                objective_fr: Some("Analyser la baisse du canal USSD".into()),
                kind: "constat".into(),
                statement_fr: "Le montant réussi USSD recule sur la journée.".into(),
                status: "etabli".into(),
                evidence: vec![r_ok.clone()],
                next_check_fr: None,
                finding_id: None,
                reason_fr: None,
            },
        )
        .unwrap();
        assert_eq!(created.status, "etabli");
        assert!(created.event_id.is_none());

        // 4) Evidence with different non-comparison scope is rejected
        let scope_err = record_finding_in_db(
            &conn,
            "conv_1",
            &scope_a,
            &RecordFindingInput {
                investigation_id: Some(created.investigation_id.clone()),
                objective_fr: None,
                kind: "constat".into(),
                statement_fr: "Autre constat".into(),
                status: "etabli".into(),
                evidence: vec![r_other],
                next_check_fr: None,
                finding_id: None,
                reason_fr: None,
            },
        )
        .unwrap_err();
        assert!(scope_err.contains("périmètre"));

        // 5) Contradiction with comparison evidence appends finding_event and preserves original statement_fr
        let contradicted = record_finding_in_db(
            &conn,
            "conv_1",
            &scope_a,
            &RecordFindingInput {
                investigation_id: Some(created.investigation_id.clone()),
                objective_fr: None,
                kind: "constat".into(),
                statement_fr: "Tentative de réécriture qui doit être ignorée".into(),
                status: "contredit".into(),
                evidence: vec![r_cmp.clone()],
                next_check_fr: None,
                finding_id: Some(created.finding_id.clone()),
                reason_fr: Some("La comparaison J-1 montre une hausse nette.".into()),
            },
        )
        .unwrap();
        assert_eq!(contradicted.status, "contredit");
        assert!(contradicted.event_id.is_some());

        let detail = get_investigation_from_conn(&conn, &created.investigation_id).unwrap();
        assert_eq!(detail.findings.len(), 1);
        let finding = &detail.findings[0];
        assert_eq!(
            finding.statement_fr,
            "Le montant réussi USSD recule sur la journée."
        );
        assert_eq!(finding.status, "contredit");
        assert_eq!(finding.events.len(), 1);
        assert_eq!(finding.events[0].from_status, "etabli");
        assert_eq!(finding.events[0].to_status, "contredit");
        assert_eq!(finding.events[0].evidence, vec![r_cmp]);

        drop(conn);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn slice5_brief_optimistic_revisions_action_preservation_and_conversation_delete_survival() {
        let (dir, conn) = make_test_db();
        conn.execute(
            "INSERT INTO chat_conversation (id, title, dataset_id, model, pinned, created_at, updated_at)
             VALUES ('conv_brief', 'Passation', NULL, NULL, 0, 1, 1)",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO chat_message (id, conversation_id, role, content, created_at, parts)
             VALUES ('msg_brief', 'conv_brief', 'assistant', 'ok', 2, NULL)",
            [],
        )
        .unwrap();

        let r1 = seed_verified_result(&conn, "fp_b1", json!({"v": 1, "k": "b1"}));
        add_result_ref(&conn, &r1, "message", "msg_brief").unwrap();

        // 1) propose_brief creates revision 1 and registers 'brief' ref
        let created = propose_brief_in_db(
            &conn,
            Some("conv_brief"),
            &ProposeBriefInput {
                brief_id: None,
                title_fr: Some("Passation soir".into()),
                expected_revision: None,
                sections: json!({
                    "situation": "Activité stable",
                    "impact": "Aucun impact majeur",
                    "faitsVerifies": [{ "textFr": "Montant vérifié", "resultId": r1 }],
                    "pointsOuverts": [{ "textFr": "Vérifier pics 18h", "hypothesis": true }]
                }),
                actions: vec![ProposeBriefActionInput {
                    text_fr: "Contacter l'astreinte USSD".into(),
                }],
            },
        )
        .unwrap();
        assert_eq!(created.revision, Some(1));
        assert!(created.pending_proposal_id.is_none());

        // 2) User updates action owner & status
        let brief_v1 = get_brief_from_conn(&conn, &created.brief_id).unwrap();
        assert_eq!(brief_v1.actions.len(), 1);
        let action_id = brief_v1.actions[0].id.clone();

        let updated_action = update_brief_action_in_conn(
            &conn,
            &BriefActionUpdateInput {
                action_id: action_id.clone(),
                expected_revision: 1,
                owner_label: Some("Equipe Exploitation".into()),
                status: Some("en-cours".into()),
                text_fr: None,
            },
        )
        .unwrap();
        assert_eq!(updated_action.revision, 2);
        assert_eq!(updated_action.status, "en-cours");
        assert_eq!(
            updated_action.owner_label.as_deref(),
            Some("Equipe Exploitation")
        );

        // 3) User saves revision 2; stale expectedRevision=1 returns revision-conflict
        let saved = save_brief_revision_in_conn(
            &conn,
            &BriefSaveRevisionInput {
                brief_id: created.brief_id.clone(),
                expected_revision: 1,
                content: json!({
                    "situation": "Edit utilisateur manuel",
                    "faitsVerifies": [{ "textFr": "Montant vérifié", "resultId": r1 }]
                }),
                title_fr: None,
                clear_pending_proposal: None,
            },
        )
        .unwrap();
        assert_eq!(saved.revision, 2);

        let conflict = save_brief_revision_in_conn(
            &conn,
            &BriefSaveRevisionInput {
                brief_id: created.brief_id.clone(),
                expected_revision: 1,
                content: json!({"situation": "Stale"}),
                title_fr: None,
                clear_pending_proposal: None,
            },
        )
        .unwrap_err();
        assert!(conflict.contains("revision-conflict"));

        // 4) propose_brief with stale revision records pending_proposal_json and never overwrites user edits or actions
        let pending = propose_brief_in_db(
            &conn,
            Some("conv_brief"),
            &ProposeBriefInput {
                brief_id: Some(created.brief_id.clone()),
                title_fr: None,
                expected_revision: Some(1),
                sections: json!({
                    "situation": "Proposition modèle en conflit",
                    "faitsVerifies": [{ "textFr": "Montant vérifié", "resultId": r1 }]
                }),
                actions: vec![ProposeBriefActionInput {
                    text_fr: "Contacter l'astreinte USSD".into(),
                }],
            },
        )
        .unwrap();
        assert!(pending.revision.is_none());
        assert!(pending.pending_proposal_id.is_some());

        // 5) propose_brief with matching revision=2 updates content but preserves action status/owner_label
        let applied = propose_brief_in_db(
            &conn,
            Some("conv_brief"),
            &ProposeBriefInput {
                brief_id: Some(created.brief_id.clone()),
                title_fr: None,
                expected_revision: Some(2),
                sections: json!({
                    "situation": "Mise à jour alignée",
                    "faitsVerifies": [{ "textFr": "Montant vérifié", "resultId": r1 }]
                }),
                actions: vec![
                    ProposeBriefActionInput {
                        text_fr: "Contacter l'astreinte USSD".into(),
                    },
                    ProposeBriefActionInput {
                        text_fr: "Archiver le rapport".into(),
                    },
                ],
            },
        )
        .unwrap();
        assert_eq!(applied.revision, Some(3));

        let brief_v3 = get_brief_from_conn(&conn, &created.brief_id).unwrap();
        assert!(brief_v3.pending_proposal.is_some());
        assert_eq!(brief_v3.actions.len(), 2);
        let original_action = brief_v3.actions.iter().find(|a| a.id == action_id).unwrap();
        assert_eq!(original_action.status, "en-cours");
        assert_eq!(
            original_action.owner_label.as_deref(),
            Some("Equipe Exploitation")
        );

        // 6) Deleting originating conversation keeps brief & its analysis_result alive
        delete_conversation_with_gc(&conn, "conv_brief").unwrap();

        let brief_after_delete = get_brief_from_conn(&conn, &created.brief_id).unwrap();
        assert!(brief_after_delete.conversation_id.is_none());
        assert_eq!(brief_after_delete.revision, 3);
        assert!(
            get_analysis_result_from_conn(
                &conn,
                &AnalysisResultGetInput {
                    result_id: r1,
                    page: None,
                },
            )
            .is_ok()
        );

        drop(conn);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn slice6_refresh_idempotency_opt_out_cancel_and_non_destructive_adopt() {
        let (dir, conn) = make_test_db();

        // 1) Bind dataset gen_1 creating a new source family
        let bind1 = bind_source_family_in_conn(
            &conn,
            &SourceFamilyBindInput {
                dataset_id: "ds_telecom".into(),
                generation: "gen_1".into(),
                source_family_id: None,
                create_label_fr: Some("Transactions journalières".into()),
                create: None,
                schema_fingerprint: None,
            },
            "sha256_schema_v1",
        )
        .unwrap();
        assert!(bind1.compatible);

        // 2) Create two saved analyses: one enabled, one disabled (opt-out)
        let sa_enabled = create_saved_analysis_in_conn(
            &conn,
            &SavedAnalysisCreateInput {
                title_fr: "Suivi quotidien canaux".into(),
                source_family_id: bind1.source_family_id.clone(),
                period_rule: "rolling-1d".into(),
                from_result_ids: vec![],
                refresh_enabled: Some(true),
            },
        )
        .unwrap();
        let sa_disabled = create_saved_analysis_in_conn(
            &conn,
            &SavedAnalysisCreateInput {
                title_fr: "Archive ponctuelle".into(),
                source_family_id: bind1.source_family_id.clone(),
                period_rule: "fixed".into(),
                from_result_ids: vec![],
                refresh_enabled: Some(true),
            },
        )
        .unwrap();
        let toggled = set_saved_analysis_refresh_in_conn(
            &conn,
            &SavedAnalysisSetRefreshInput {
                id: sa_disabled.id.clone(),
                enabled: false,
            },
        )
        .unwrap();
        assert!(!toggled.refresh_enabled);

        // 3) Bind new generation gen_2 with compatible schema
        let bind2 = bind_source_family_in_conn(
            &conn,
            &SourceFamilyBindInput {
                dataset_id: "ds_telecom".into(),
                generation: "gen_2".into(),
                source_family_id: Some(bind1.source_family_id.clone()),
                create_label_fr: None,
                create: None,
                schema_fingerprint: None,
            },
            "sha256_schema_v1",
        )
        .unwrap();
        assert!(bind2.compatible);

        // 4) refresh_on_import_committed called twice -> idempotent, only 1 run for enabled analysis, 0 for disabled
        let first = refresh_on_import_committed_in_conn(
            &conn,
            &RefreshOnImportCommittedInput {
                dataset_id: "ds_telecom".into(),
                generation: "gen_2".into(),
            },
        )
        .unwrap();
        let second = refresh_on_import_committed_in_conn(
            &conn,
            &RefreshOnImportCommittedInput {
                dataset_id: "ds_telecom".into(),
                generation: "gen_2".into(),
            },
        )
        .unwrap();
        assert_eq!(first.run_ids.len(), 1);
        assert_eq!(first.run_ids, second.run_ids);
        assert_eq!(
            list_refresh_runs_from_conn(&conn, &sa_enabled.id)
                .unwrap()
                .len(),
            1
        );
        assert!(
            list_refresh_runs_from_conn(&conn, &sa_disabled.id)
                .unwrap()
                .is_empty()
        );

        let run_id = first.run_ids[0].clone();

        // 5) Attach a new verified result to the run and adopt it into a brief without overwriting manual edits
        let r_new = seed_verified_result(&conn, "fp_new_gen2", json!({"v": 1, "gen": "gen_2"}));
        conn.execute(
            "UPDATE refresh_run SET status = 'termine', new_result_ids_json = ?1 WHERE id = ?2",
            params![serde_json::to_string(&vec![r_new.clone()]).unwrap(), run_id],
        )
        .unwrap();

        let brief = propose_brief_in_db(
            &conn,
            None,
            &ProposeBriefInput {
                brief_id: None,
                title_fr: Some("Note manuelle".into()),
                expected_revision: None,
                sections: json!({
                    "situation": "Texte manuel précieux à ne jamais écraser"
                }),
                actions: vec![],
            },
        )
        .unwrap();

        let adopted = adopt_refresh_run_in_conn(
            &conn,
            &RefreshAdoptInput {
                run_id: run_id.clone(),
                target: RefreshAdoptTarget {
                    brief_id: Some(brief.brief_id.clone()),
                    pin_id: None,
                },
            },
        )
        .unwrap();
        assert_eq!(adopted.revision, Some(2));

        let brief_after = get_brief_from_conn(&conn, &brief.brief_id).unwrap();
        assert_eq!(brief_after.revision, 2);
        assert_eq!(
            brief_after.content["situation"],
            json!("Texte manuel précieux à ne jamais écraser")
        );
        assert_eq!(
            brief_after.content["adoptedRefreshes"]
                .as_array()
                .unwrap()
                .len(),
            1
        );

        // Adopting into a pin allocates a new pin_id without overwriting the original
        let adopted_pin = adopt_refresh_run_in_conn(
            &conn,
            &RefreshAdoptInput {
                run_id: run_id.clone(),
                target: RefreshAdoptTarget {
                    brief_id: None,
                    pin_id: Some("pin_original".into()),
                },
            },
        )
        .unwrap();
        assert!(
            adopted_pin
                .pin_id
                .as_deref()
                .is_some_and(|p| p != "pin_original")
        );

        // 6) Cancel a run -> status becomes "annule" and cannot be adopted
        let cancelled = cancel_refresh_run_in_conn(&conn, &run_id).unwrap();
        assert_eq!(cancelled.status, "annule");
        assert!(
            adopt_refresh_run_in_conn(
                &conn,
                &RefreshAdoptInput {
                    run_id,
                    target: RefreshAdoptTarget {
                        brief_id: Some(brief.brief_id),
                        pin_id: None,
                    },
                },
            )
            .is_err()
        );

        drop(conn);
        std::fs::remove_dir_all(dir).unwrap();
    }
}
