use crate::chat::{
    AnalysisResultGetInput, InsertAnalysisResultInput, find_reusable_analysis_result,
    get_analysis_result_from_conn, insert_or_reuse_analysis_result, open_chat_db, save_turn_scope,
};
use crate::duckdb_engine::{DuckDbManager, assert_single_select_sql};
use crate::state::{AppState, random_hex};
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::collections::{BTreeMap, HashMap};
use tauri::State;
use ts_rs::TS;

pub const MODEL_FACING_MAX_ROWS: usize = 50;

fn default_v1() -> u32 {
    1
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct OperationalPeriod {
    pub start: String,
    pub end: String,
    pub timezone: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct OperationalComparison {
    pub rule: String,
    #[serde(default)]
    #[serde(skip_serializing_if = "Option::is_none")]
    pub start: Option<String>,
    #[serde(default)]
    #[serde(skip_serializing_if = "Option::is_none")]
    pub end: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct OperationalFilter {
    pub dimension_id: String,
    pub op: String,
    pub values: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct OperationalScope {
    #[serde(default = "default_v1")]
    pub v: u32,
    pub dataset_id: String,
    pub dataset_generation: String,
    pub period: OperationalPeriod,
    pub comparison: OperationalComparison,
    pub population: String,
    #[serde(default)]
    pub filters: Vec<OperationalFilter>,
    pub spec_fingerprint: String,
    #[serde(default)]
    pub metric_variants: BTreeMap<String, String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct MetricDimensionDescriptor {
    pub id: String,
    pub label_fr: String,
    #[serde(default = "default_dimension_kind")]
    pub kind: String,
}

fn default_dimension_kind() -> String {
    "business-channel".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct VerifiedResultField {
    pub id: String,
    pub label_fr: String,
    pub unit: String,
    pub role: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct ResultCompleteness {
    #[serde(default = "default_v1")]
    pub v: u32,
    #[serde(default = "default_true")]
    pub complete: bool,
    #[serde(default)]
    pub reasons: Vec<String>,
    #[serde(default)]
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
}

fn default_true() -> bool {
    true
}

impl Default for ResultCompleteness {
    fn default() -> Self {
        Self {
            v: 1,
            complete: true,
            reasons: Vec::new(),
            reason: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct MetricDefinitionSummary {
    pub label_fr: String,
    pub population: String,
    #[serde(default)]
    #[serde(skip_serializing_if = "Option::is_none")]
    pub denominator: Option<String>,
    #[serde(default)]
    pub exclusions: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct MetricVariantCandidate {
    pub variant: String,
    pub label_fr: String,
    pub definition_fr: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct VerifiedResult {
    #[serde(default = "default_v1")]
    pub v: u32,
    pub id: String,
    pub source_kind: String,
    #[serde(default)]
    #[serde(skip_serializing_if = "Option::is_none")]
    pub metric_id: Option<String>,
    #[serde(default)]
    #[serde(skip_serializing_if = "Option::is_none")]
    pub metric_variant: Option<String>,
    #[serde(default)]
    #[serde(skip_serializing_if = "Option::is_none")]
    pub definition_fingerprint: Option<String>,
    #[serde(default)]
    #[serde(skip_serializing_if = "Option::is_none")]
    pub dimension_id: Option<String>,
    pub scope: Value,
    pub fields: Vec<VerifiedResultField>,
    pub rows: Vec<Map<String, Value>>,
    pub row_count_total: usize,
    pub truncated: bool,
    pub completeness: ResultCompleteness,
    pub query_text: String,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct MetricRecipeInput {
    #[serde(default)]
    pub handle: Option<String>,
    pub metric_id: String,
    pub variant: String,
    pub definition_fingerprint: String,
    pub label_fr: String,
    pub unit: String,
    #[serde(default)]
    #[serde(skip_serializing_if = "Option::is_none")]
    pub currency_code: Option<String>,
    pub population: String,
    #[serde(default)]
    #[serde(skip_serializing_if = "Option::is_none")]
    pub denominator: Option<String>,
    #[serde(default)]
    pub exclusions: Vec<String>,
    #[serde(default)]
    pub dimensions: Vec<MetricDimensionDescriptor>,
    #[serde(default)]
    pub dimension_id: Option<String>,
    pub sql: String,
    #[serde(default)]
    pub params: Vec<Value>,
    #[serde(default)]
    pub fields: Vec<VerifiedResultField>,
    #[serde(default)]
    pub zero_denominator_rule: Option<String>,
    #[serde(default)]
    pub denominator_field_id: Option<String>,
    #[serde(default)]
    pub measure_field_id: Option<String>,
    #[serde(default)]
    pub variant_candidates: Vec<MetricVariantCandidate>,
    pub scope: OperationalScope,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct RegisterTurnRecipesInput {
    pub conversation_id: String,
    pub turn_id: String,
    pub scope_revision: i64,
    pub scope: OperationalScope,
    pub recipes: Vec<MetricRecipeInput>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct RegisterTurnRecipesResult {
    pub handles: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct ListMetricsEntry {
    pub handle: String,
    pub metric_id: String,
    pub variant: String,
    pub label_fr: String,
    pub unit: String,
    #[serde(default)]
    #[serde(skip_serializing_if = "Option::is_none")]
    pub currency_code: Option<String>,
    pub dimensions: Vec<MetricDimensionDescriptor>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct ListMetricsResponse {
    pub scope: OperationalScope,
    pub metrics: Vec<ListMetricsEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct EvaluateMetricRequest {
    pub metric: String,
    #[serde(default)]
    pub dimension: Option<String>,
    #[serde(default)]
    pub compare: Option<bool>,
    #[serde(default)]
    pub sort: Option<String>,
    #[serde(default)]
    pub limit: Option<usize>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct EvaluateMetricResponse {
    pub result_id: String,
    pub fields: Vec<VerifiedResultField>,
    pub rows: Vec<Map<String, Value>>,
    pub row_count_total: usize,
    pub truncated: bool,
    pub completeness: ResultCompleteness,
    pub definition: MetricDefinitionSummary,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct MetricToolError {
    pub code: String,
    pub message_fr: String,
    pub hint_fr: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub variants: Vec<MetricVariantCandidate>,
}

impl MetricToolError {
    pub fn to_tool_string(&self) -> String {
        serde_json::to_string(self)
            .unwrap_or_else(|_| format!("[{}] {} ({})", self.code, self.message_fr, self.hint_fr))
    }
}

#[derive(Debug, Clone)]
pub struct RegisteredMetricRecipe {
    pub handle: String,
    pub recipe: MetricRecipeInput,
}

#[derive(Debug, Clone)]
pub struct TurnRecipeBundle {
    #[allow(dead_code)]
    pub conversation_id: String,
    #[allow(dead_code)]
    pub turn_id: String,
    #[allow(dead_code)]
    pub scope_revision: i64,
    pub scope: OperationalScope,
    pub recipes: Vec<RegisteredMetricRecipe>,
}

#[derive(Default)]
pub struct TurnRecipeRegistry {
    bundles: HashMap<(String, String), TurnRecipeBundle>,
    latest_turn_by_conversation: HashMap<String, String>,
}

impl TurnRecipeRegistry {
    pub fn register_turn_recipes(
        &mut self,
        input: RegisterTurnRecipesInput,
        duckdb: &DuckDbManager,
    ) -> Result<RegisterTurnRecipesResult, String> {
        if input.conversation_id.trim().is_empty() || input.turn_id.trim().is_empty() {
            return Err("Identifiant de conversation ou de tour manquant.".into());
        }
        if !input.scope.period.start.is_empty()
            && !input.scope.period.end.is_empty()
            && input.scope.period.start >= input.scope.period.end
        {
            return Err(
                "Période invalide : la date de début doit être strictement antérieure à la date de fin."
                    .into(),
            );
        }

        let live_generation = duckdb
            .get_dataset_generation(&input.scope.dataset_id)
            .ok_or_else(|| {
                format!(
                    "Jeu de données introuvable dans DuckDB : {}.",
                    input.scope.dataset_id
                )
            })?;
        if live_generation != input.scope.dataset_generation {
            return Err(
                "Génération du jeu de données obsolète (stale-generation) : le jeu de données a été remplacé depuis le gel du périmètre."
                    .into(),
            );
        }

        let mut registered = Vec::with_capacity(input.recipes.len());
        let mut handles = Vec::with_capacity(input.recipes.len());

        for mut recipe in input.recipes {
            assert_single_select_sql(&recipe.sql)?;
            if recipe.scope.dataset_id != input.scope.dataset_id {
                return Err(
                    "Chaque recette doit cibler le même jeu de données que le périmètre du tour."
                        .into(),
                );
            }
            if recipe.scope.dataset_generation != live_generation {
                return Err(
                    "Génération du jeu de données obsolète (stale-generation) sur une recette de métrique."
                        .into(),
                );
            }
            let handle = format!("m_{}", random_hex(8));
            recipe.handle = Some(handle.clone());
            handles.push(handle.clone());
            registered.push(RegisteredMetricRecipe { handle, recipe });
        }

        let key = (input.conversation_id.clone(), input.turn_id.clone());
        self.latest_turn_by_conversation
            .insert(input.conversation_id.clone(), input.turn_id.clone());
        self.bundles.insert(
            key,
            TurnRecipeBundle {
                conversation_id: input.conversation_id,
                turn_id: input.turn_id,
                scope_revision: input.scope_revision,
                scope: input.scope,
                recipes: registered,
            },
        );

        Ok(RegisterTurnRecipesResult { handles })
    }

    pub fn clear_turn_recipes(&mut self, conversation_id: &str, turn_id: &str) {
        self.bundles
            .remove(&(conversation_id.to_string(), turn_id.to_string()));
        if self
            .latest_turn_by_conversation
            .get(conversation_id)
            .is_some_and(|latest| latest == turn_id)
        {
            self.latest_turn_by_conversation.remove(conversation_id);
        }
    }

    pub fn get_turn_bundle(
        &self,
        conversation_id: &str,
        turn_id: Option<&str>,
    ) -> Option<&TurnRecipeBundle> {
        if let Some(tid) = turn_id {
            if let Some(bundle) = self
                .bundles
                .get(&(conversation_id.to_string(), tid.to_string()))
            {
                return Some(bundle);
            }
        }
        let latest = self.latest_turn_by_conversation.get(conversation_id)?;
        self.bundles
            .get(&(conversation_id.to_string(), latest.clone()))
    }

    pub fn list_metrics(
        &self,
        conversation_id: &str,
        turn_id: Option<&str>,
    ) -> Result<ListMetricsResponse, String> {
        let bundle = self
            .get_turn_bundle(conversation_id, turn_id)
            .ok_or_else(|| {
                "Aucune métrique vérifiée n'est enregistrée pour ce tour.".to_string()
            })?;
        let metrics = bundle
            .recipes
            .iter()
            .map(|entry| ListMetricsEntry {
                handle: entry.handle.clone(),
                metric_id: entry.recipe.metric_id.clone(),
                variant: entry.recipe.variant.clone(),
                label_fr: entry.recipe.label_fr.clone(),
                unit: entry.recipe.unit.clone(),
                currency_code: entry.recipe.currency_code.clone(),
                dimensions: entry.recipe.dimensions.clone(),
            })
            .collect();
        Ok(ListMetricsResponse {
            scope: bundle.scope.clone(),
            metrics,
        })
    }
}

#[tauri::command]
pub fn moudir_register_turn_recipes(
    input: RegisterTurnRecipesInput,
    state: State<'_, AppState>,
) -> Result<RegisterTurnRecipesResult, String> {
    state.ensure_unlocked()?;
    let conv_id = input.conversation_id.clone();
    let turn_id = input.turn_id.clone();
    let scope_revision = input.scope_revision;
    let scope_val = serde_json::to_value(&input.scope).map_err(|e| e.to_string())?;
    let result = {
        let duckdb = state
            .duckdb()?
            .lock()
            .map_err(|_| "DuckDB lock poisoned".to_string())?;
        let mut registry = state
            .turn_recipes
            .lock()
            .map_err(|_| "Turn recipe registry lock poisoned".to_string())?;
        registry.register_turn_recipes(input, &duckdb)?
    };
    if let Ok(chat_db) = open_chat_db(&state.databases_dir) {
        let _ = save_turn_scope(&chat_db, &conv_id, &turn_id, scope_revision, &scope_val);
    }
    Ok(result)
}

fn infer_fields_from_columns(
    columns: &[String],
    recipe: &MetricRecipeInput,
    effective_dimension: Option<&str>,
) -> Vec<VerifiedResultField> {
    if !recipe.fields.is_empty() {
        return recipe.fields.clone();
    }
    columns
        .iter()
        .map(|col| {
            let is_dim = effective_dimension.is_some_and(|d| d.eq_ignore_ascii_case(col))
                || recipe
                    .dimensions
                    .iter()
                    .any(|d| d.id.eq_ignore_ascii_case(col));
            if is_dim {
                let label = recipe
                    .dimensions
                    .iter()
                    .find(|d| d.id.eq_ignore_ascii_case(col))
                    .map_or_else(|| col.clone(), |d| d.label_fr.clone());
                VerifiedResultField {
                    id: col.clone(),
                    label_fr: label,
                    unit: "category".to_string(),
                    role: "dimension".to_string(),
                }
            } else {
                VerifiedResultField {
                    id: col.clone(),
                    label_fr: recipe.label_fr.clone(),
                    unit: recipe.unit.clone(),
                    role: "measure".to_string(),
                }
            }
        })
        .collect()
}

fn is_zero_number(val: &Value) -> bool {
    match val {
        Value::Number(n) => n.as_f64().is_some_and(|f| f == 0.0),
        _ => false,
    }
}

fn apply_zero_denominator_guard(
    rows: &mut [Map<String, Value>],
    recipe: &MetricRecipeInput,
    fields: &[VerifiedResultField],
    completeness: &mut ResultCompleteness,
) {
    let applies = recipe.metric_id == "success-rate"
        || recipe.unit == "ratio"
        || recipe.zero_denominator_rule.is_some();
    if !applies {
        return;
    }

    let denom_candidates: Vec<&str> = match recipe.denominator_field_id.as_deref() {
        Some(name) => vec![name],
        None => vec!["denominator", "total", "total_count", "volume"],
    };
    let measure_field = recipe
        .measure_field_id
        .as_deref()
        .or_else(|| {
            fields
                .iter()
                .find(|f| f.role == "measure" && f.unit == "ratio")
                .map(|f| f.id.as_str())
        })
        .or_else(|| {
            fields
                .iter()
                .find(|f| f.role == "measure")
                .map(|f| f.id.as_str())
        })
        .unwrap_or(recipe.metric_id.as_str());

    let mut zero_denom_hit = false;
    for row in rows.iter_mut() {
        let denom_is_zero = denom_candidates
            .iter()
            .find_map(|key| row.get(*key))
            .is_some_and(is_zero_number);
        let measure_is_null = row.get(measure_field).is_some_and(Value::is_null);

        if denom_is_zero {
            row.insert(measure_field.to_string(), Value::Null);
            zero_denom_hit = true;
        } else if measure_is_null && denom_candidates.iter().any(|k| row.contains_key(*k)) {
            zero_denom_hit = true;
        }
    }

    if zero_denom_hit {
        completeness.complete = false;
        completeness.reason = Some("zero-denominator".to_string());
        let note =
            "Dénominateur nul : le taux est marqué indisponible (null), jamais 0.".to_string();
        if !completeness.reasons.contains(&note) {
            completeness.reasons.push(note);
        }
    }
}

fn sort_rows_by_measure(
    rows: &mut [Map<String, Value>],
    fields: &[VerifiedResultField],
    sort: &str,
) {
    let Some(measure_id) = fields
        .iter()
        .find(|f| f.role == "measure")
        .map(|f| f.id.as_str())
    else {
        return;
    };
    let desc = sort == "desc";
    rows.sort_by(|a, b| {
        let av = a.get(measure_id).and_then(Value::as_f64);
        let bv = b.get(measure_id).and_then(Value::as_f64);
        match (av, bv) {
            (Some(x), Some(y)) => {
                if desc {
                    y.total_cmp(&x)
                } else {
                    x.total_cmp(&y)
                }
            }
            (Some(_), None) => std::cmp::Ordering::Less,
            (None, Some(_)) => std::cmp::Ordering::Greater,
            (None, None) => std::cmp::Ordering::Equal,
        }
    });
}

pub fn evaluate_registered_metric(
    registry: &TurnRecipeRegistry,
    conversation_id: &str,
    turn_id: Option<&str>,
    request: EvaluateMetricRequest,
    duckdb: &DuckDbManager,
    chat_db: &Connection,
) -> Result<EvaluateMetricResponse, MetricToolError> {
    let bundle = registry
        .get_turn_bundle(conversation_id, turn_id)
        .ok_or_else(|| MetricToolError {
            code: "definition-unavailable".into(),
            message_fr: "Aucune recette de métrique vérifiée n'est enregistrée pour ce tour."
                .into(),
            hint_fr:
                "Demandez une clarification ou vérifiez qu'un périmètre opérationnel est actif."
                    .into(),
            variants: Vec::new(),
        })?;

    let matched_entry = bundle
        .recipes
        .iter()
        .find(|r| r.handle == request.metric)
        .ok_or_else(|| MetricToolError {
            code: "unknown-metric".into(),
            message_fr: format!(
                "L'identifiant de métrique « {} » n'est pas enregistré pour ce tour.",
                request.metric
            ),
            hint_fr: "Appelez list_metrics pour obtenir les handles valides de ce tour.".into(),
            variants: Vec::new(),
        })?;

    if let Some(limit) = request.limit {
        if !(1..=MODEL_FACING_MAX_ROWS).contains(&limit) {
            return Err(MetricToolError {
                code: "invalid-parameter".into(),
                message_fr: format!(
                    "La limite demandée ({limit}) doit être comprise entre 1 et {MODEL_FACING_MAX_ROWS}."
                ),
                hint_fr: "Spécifiez un entier limit entre 1 et 50.".into(),
                variants: Vec::new(),
            });
        }
    }

    if let Some(sort) = request.sort.as_deref() {
        if !matches!(sort, "asc" | "desc") {
            return Err(MetricToolError {
                code: "invalid-parameter".into(),
                message_fr: format!("Ordre de tri invalide : « {sort} »."),
                hint_fr: "Utilisez sort = \"asc\" ou \"desc\".".into(),
                variants: Vec::new(),
            });
        }
    }

    // Resolve dimension: if requested, verify it is supported by the metric.
    let selected_recipe: &MetricRecipeInput = if let Some(ref dim) = request.dimension {
        let supported = matched_entry.recipe.dimensions.iter().any(|d| d.id == *dim)
            || matched_entry.recipe.dimension_id.as_deref() == Some(dim.as_str());
        if !supported {
            let allowed: Vec<&str> = matched_entry
                .recipe
                .dimensions
                .iter()
                .map(|d| d.id.as_str())
                .collect();
            return Err(MetricToolError {
                code: "unsupported-dimension".into(),
                message_fr: format!(
                    "La dimension « {dim} » n'est pas prise en charge pour la métrique « {} ».",
                    matched_entry.recipe.label_fr
                ),
                hint_fr: if allowed.is_empty() {
                    "Cette métrique ne propose aucune ventilation par dimension.".into()
                } else {
                    format!(
                        "Dimensions autorisées pour cette métrique : {}.",
                        allowed.join(", ")
                    )
                },
                variants: Vec::new(),
            });
        }
        bundle
            .recipes
            .iter()
            .find(|r| {
                r.recipe.metric_id == matched_entry.recipe.metric_id
                    && r.recipe.variant == matched_entry.recipe.variant
                    && r.recipe.dimension_id.as_deref() == Some(dim.as_str())
            })
            .map_or(&matched_entry.recipe, |r| &r.recipe)
    } else {
        &matched_entry.recipe
    };

    // Check variant ambiguity: never merge or pick a silent default.
    let chosen_variant = selected_recipe
        .scope
        .metric_variants
        .get(&selected_recipe.metric_id);
    if chosen_variant.is_none() {
        let mut candidates: Vec<MetricVariantCandidate> =
            selected_recipe.variant_candidates.clone();
        if candidates.is_empty() {
            let mut seen = Vec::new();
            for entry in &bundle.recipes {
                if entry.recipe.metric_id == selected_recipe.metric_id
                    && !seen.contains(&entry.recipe.variant)
                {
                    seen.push(entry.recipe.variant.clone());
                    candidates.push(MetricVariantCandidate {
                        variant: entry.recipe.variant.clone(),
                        label_fr: entry.recipe.label_fr.clone(),
                        definition_fr: entry.recipe.population.clone(),
                    });
                }
            }
        }
        if candidates.len() > 1 {
            return Err(MetricToolError {
                code: "variant-required".into(),
                message_fr: format!(
                    "Plusieurs définitions validées s'appliquent à « {} » et aucune variante n'a été choisie dans le périmètre.",
                    selected_recipe.label_fr
                ),
                hint_fr: "Appelez request_clarification avec les variantes proposées et leurs définitions en français pour que l'utilisateur choisisse.".into(),
                variants: candidates,
            });
        }
    }

    // Verify live dataset generation matches frozen scope.
    let live_generation = duckdb.get_dataset_generation(&selected_recipe.scope.dataset_id);
    if live_generation.as_deref() != Some(selected_recipe.scope.dataset_generation.as_str()) {
        return Err(MetricToolError {
            code: "stale-generation".into(),
            message_fr: "Le jeu de données a été remplacé depuis le gel du périmètre de ce tour."
                .into(),
            hint_fr: "L'analyse doit être relancée sur la nouvelle génération du jeu de données."
                .into(),
            variants: Vec::new(),
        });
    }

    let effective_dimension = request
        .dimension
        .clone()
        .or_else(|| selected_recipe.dimension_id.clone());
    let scope_value =
        serde_json::to_value(&selected_recipe.scope).map_err(|e| MetricToolError {
            code: "internal-error".into(),
            message_fr: format!("Impossible de sérialiser le périmètre : {e}"),
            hint_fr: "Réessayez l'évaluation.".into(),
            variants: Vec::new(),
        })?;

    // Check if an identical immutable result is already persisted in chat.db.
    let persisted = if let Ok(Some(existing)) = find_reusable_analysis_result(
        chat_db,
        &selected_recipe.definition_fingerprint,
        effective_dimension.as_deref(),
        &scope_value,
    ) {
        existing
    } else {
        let query_out = duckdb
            .run_parameterized_read_only_query(&selected_recipe.sql, &selected_recipe.params)
            .map_err(|e| MetricToolError {
                code: "query-execution-error".into(),
                message_fr: format!("Échec d'exécution de la métrique vérifiée : {e}"),
                hint_fr: "Vérifiez le jeu de données actif et le périmètre.".into(),
                variants: Vec::new(),
            })?;

        let fields = infer_fields_from_columns(
            &query_out.columns,
            selected_recipe,
            effective_dimension.as_deref(),
        );
        let mut rows = query_out.rows;
        let mut completeness = ResultCompleteness::default();
        apply_zero_denominator_guard(&mut rows, selected_recipe, &fields, &mut completeness);

        let row_count_total = rows.len();
        insert_or_reuse_analysis_result(
            chat_db,
            InsertAnalysisResultInput {
                source_kind: "verified-metric".to_string(),
                metric_id: Some(selected_recipe.metric_id.clone()),
                metric_variant: Some(selected_recipe.variant.clone()),
                definition_fingerprint: Some(selected_recipe.definition_fingerprint.clone()),
                dimension_id: effective_dimension,
                scope: scope_value,
                fields,
                rows,
                row_count_total,
                completeness,
                query_text: selected_recipe.sql.clone(),
            },
        )
        .map_err(|e| MetricToolError {
            code: "persistence-error".into(),
            message_fr: e,
            hint_fr: "Vérifiez la base locale chat.db avant de réessayer.".into(),
            variants: Vec::new(),
        })?
    };

    let mut page_rows = persisted.rows;
    if let Some(sort) = request.sort.as_deref() {
        sort_rows_by_measure(&mut page_rows, &persisted.fields, sort);
    }
    let cap = request
        .limit
        .unwrap_or(MODEL_FACING_MAX_ROWS)
        .min(MODEL_FACING_MAX_ROWS);
    let page_truncated = persisted.truncated || page_rows.len() > cap;
    page_rows.truncate(cap);

    Ok(EvaluateMetricResponse {
        result_id: persisted.id,
        fields: persisted.fields,
        rows: page_rows,
        row_count_total: persisted.row_count_total,
        truncated: page_truncated,
        completeness: persisted.completeness,
        definition: MetricDefinitionSummary {
            label_fr: selected_recipe.label_fr.clone(),
            population: selected_recipe.population.clone(),
            denominator: selected_recipe.denominator.clone(),
            exclusions: selected_recipe.exclusions.clone(),
        },
    })
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct ResultLinkedChartPayload {
    pub status: String,
    pub source_kind: String,
    pub result_id: String,
    pub x: String,
    pub y: Vec<String>,
    pub chart_type: String,
    pub title: String,
    #[serde(default)]
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sort: Option<String>,
    #[serde(default)]
    #[serde(skip_serializing_if = "Option::is_none")]
    pub limit: Option<usize>,
}

fn is_allowed_chart_type(chart_type: &str) -> bool {
    matches!(
        chart_type,
        "bar" | "horizontal-bar" | "line" | "area" | "pie" | "donut" | "scatter"
    )
}

fn extract_chart_y_fields(params: &Value) -> Result<Vec<String>, MetricToolError> {
    let Some(y_val) = params.get("y") else {
        return Err(MetricToolError {
            code: "invalid-parameter".into(),
            message_fr: "Le paramètre y est requis pour un graphique lié à un résultat vérifié."
                .into(),
            hint_fr: "Passez y comme tableau d'identifiants de champs de mesure du résultat."
                .into(),
            variants: Vec::new(),
        });
    };
    let list: Vec<String> = match y_val {
        Value::String(s) if !s.trim().is_empty() => vec![s.trim().to_string()],
        Value::Array(items) => items
            .iter()
            .filter_map(Value::as_str)
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_string)
            .collect(),
        _ => Vec::new(),
    };
    if list.is_empty() {
        return Err(MetricToolError {
            code: "invalid-parameter".into(),
            message_fr: "Le paramètre y doit contenir au moins un identifiant de mesure valide."
                .into(),
            hint_fr: "Spécifiez y comme un tableau non vide de champs issus de result.fields."
                .into(),
            variants: Vec::new(),
        });
    }
    Ok(list)
}

pub fn validate_result_linked_chart(
    params: &Value,
    chat_db: &Connection,
) -> Result<ResultLinkedChartPayload, MetricToolError> {
    let result_id = params
        .get("result")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| MetricToolError {
            code: "invalid-parameter".into(),
            message_fr: "L'identifiant de résultat vérifié (result) est manquant ou vide.".into(),
            hint_fr: "Fournissez le resultId retourné par evaluate_metric.".into(),
            variants: Vec::new(),
        })?
        .to_string();

    let chart_type = params
        .get("chart_type")
        .or_else(|| params.get("chartType"))
        .and_then(Value::as_str)
        .filter(|s| is_allowed_chart_type(s))
        .ok_or_else(|| MetricToolError {
            code: "invalid-parameter".into(),
            message_fr: "Type de graphique invalide (chart_type).".into(),
            hint_fr: "Types autorisés : bar, horizontal-bar, line, area, pie, donut, scatter."
                .into(),
            variants: Vec::new(),
        })?
        .to_string();

    let title = params
        .get("title")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| MetricToolError {
            code: "invalid-parameter".into(),
            message_fr: "Le titre du graphique (title) est requis.".into(),
            hint_fr: "Ajoutez un titre clair en français pour le graphique.".into(),
            variants: Vec::new(),
        })?
        .to_string();

    let x = params
        .get("x")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| MetricToolError {
            code: "invalid-parameter".into(),
            message_fr: "Le champ d'axe x est requis pour un graphique lié à un résultat vérifié."
                .into(),
            hint_fr: "Passez un identifiant de champ présent dans result.fields.".into(),
            variants: Vec::new(),
        })?
        .to_string();

    let y = extract_chart_y_fields(params)?;

    let sort = match params.get("sort") {
        None | Some(Value::Null) => None,
        Some(Value::String(s)) if matches!(s.as_str(), "asc" | "desc") => Some(s.clone()),
        Some(_) => {
            return Err(MetricToolError {
                code: "invalid-parameter".into(),
                message_fr: "Ordre de tri invalide pour le graphique.".into(),
                hint_fr: "Utilisez sort = \"asc\" ou \"desc\".".into(),
                variants: Vec::new(),
            });
        }
    };

    let limit = match params.get("limit") {
        None | Some(Value::Null) => None,
        Some(v) => match v.as_u64() {
            Some(n) if (1..=500).contains(&n) => Some(n as usize),
            _ => {
                return Err(MetricToolError {
                    code: "invalid-parameter".into(),
                    message_fr: "Limite de graphique invalide : attendue entre 1 et 500.".into(),
                    hint_fr: "Spécifiez un entier limit compris entre 1 et 500.".into(),
                    variants: Vec::new(),
                });
            }
        },
    };

    let verified = get_analysis_result_from_conn(
        chat_db,
        &AnalysisResultGetInput {
            result_id: result_id.clone(),
            page: None,
        },
    )
    .map_err(|_| MetricToolError {
        code: "unknown-result".into(),
        message_fr: format!("Le résultat vérifié « {result_id} » est introuvable dans chat.db."),
        hint_fr:
            "Appelez evaluate_metric pour obtenir un resultId valide avant d'appeler make_chart."
                .into(),
        variants: Vec::new(),
    })?;

    let available_ids: Vec<&str> = verified.fields.iter().map(|f| f.id.as_str()).collect();

    if !verified.fields.iter().any(|f| f.id == x) {
        return Err(MetricToolError {
            code: "unknown-field".into(),
            message_fr: format!(
                "Le champ x « {x} » n'existe pas dans le résultat vérifié « {result_id} »."
            ),
            hint_fr: format!(
                "Champs disponibles dans ce résultat : {}.",
                available_ids.join(", ")
            ),
            variants: Vec::new(),
        });
    }

    let mut measure_units: Vec<String> = Vec::new();
    for y_id in &y {
        let Some(field) = verified.fields.iter().find(|f| f.id == *y_id) else {
            return Err(MetricToolError {
                code: "unknown-field".into(),
                message_fr: format!(
                    "Le champ y « {y_id} » n'existe pas dans le résultat vérifié « {result_id} »."
                ),
                hint_fr: format!(
                    "Champs disponibles dans ce résultat : {}.",
                    available_ids.join(", ")
                ),
                variants: Vec::new(),
            });
        };
        if !measure_units.contains(&field.unit) {
            measure_units.push(field.unit.clone());
        }
    }

    if measure_units.len() > 1 {
        return Err(MetricToolError {
            code: "mixed-units".into(),
            message_fr: format!(
                "Impossible de mélanger des mesures d'unités différentes sur le même graphique ({}).",
                measure_units.join(", ")
            ),
            hint_fr: "Créez deux graphiques distincts : un par unité (par exemple les montants séparés des volumes ou des taux)."
                .into(),
            variants: Vec::new(),
        });
    }

    if verified.truncated && (sort.is_some() || limit.is_some()) {
        return Err(MetricToolError {
            code: "needs-new-result".into(),
            message_fr: "Le résultat vérifié est tronqué ; appliquer un tri ou une limite sur le graphique nécessiterait des lignes absentes du résultat stocké."
                .into(),
            hint_fr: "Appelez evaluate_metric avec les paramètres sort et limit souhaités pour obtenir un nouveau résultat vérifié complet."
                .into(),
            variants: Vec::new(),
        });
    }

    Ok(ResultLinkedChartPayload {
        status: "accepted_for_rendering".to_string(),
        source_kind: "verified-result".to_string(),
        result_id,
        x,
        y,
        chart_type,
        title,
        sort,
        limit,
    })
}

pub fn validate_explicit_synthetic_chart(params: &Value) -> Result<Value, String> {
    let chart_type = params
        .get("chart_type")
        .or_else(|| params.get("chartType"))
        .and_then(Value::as_str)
        .filter(|s| is_allowed_chart_type(s))
        .ok_or_else(|| {
            "Invalid make_chart.chart_type. Allowed: bar, horizontal-bar, line, area, pie, donut, scatter."
                .to_string()
        })?;
    let title = params
        .get("title")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| "Missing or invalid title".to_string())?;
    let rows = params
        .get("data")
        .and_then(Value::as_array)
        .ok_or_else(|| "Invalid chart data".to_string())?;
    if rows.is_empty()
        || rows.len() > 50
        || rows.iter().any(|row| {
            row.get("label").and_then(Value::as_str).is_none()
                || row.get("value").and_then(Value::as_f64).is_none()
        })
    {
        return Err("Chart data must contain 1 to 50 label/value pairs".into());
    }
    if let Some(limit) = params.get("limit") {
        if !limit.as_u64().is_some_and(|n| (1..=500).contains(&n)) {
            return Err("Invalid chart limit".into());
        }
    }
    if let Some(sort) = params.get("sort") {
        if !matches!(sort.as_str(), Some("asc" | "desc")) {
            return Err("Invalid chart sort".into());
        }
    }
    Ok(serde_json::json!({
        "status": "accepted_for_rendering",
        "sourceKind": "explicit-synthetic",
        "illustrative": true,
        "chartType": chart_type,
        "title": title,
        "resolvedParameters": params,
        "note": "Données illustratives fournies explicitement. Le graphique sera affiché avec la mention « Données illustratives »."
    }))
}

pub fn check_legacy_chart_allowed(
    registry: &TurnRecipeRegistry,
    conversation_id: &str,
    turn_id: Option<&str>,
) -> Result<(), MetricToolError> {
    if registry
        .get_turn_bundle(conversation_id, turn_id)
        .is_some_and(|bundle| !bundle.recipes.is_empty())
    {
        return Err(MetricToolError {
            code: "legacy-chart-disabled".into(),
            message_fr: "La forme legacy de make_chart (colonnes brutes x/y/aggregate) est désactivée lorsqu'un catalogue de métriques vérifiées est actif pour ce tour."
                .into(),
            hint_fr: "Appelez list_metrics puis evaluate_metric pour obtenir un resultId vérifié, puis appelez make_chart avec le paramètre result."
                .into(),
            variants: Vec::new(),
        });
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::chat::open_chat_db;
    use crate::duckdb_engine::RegisteredDataset;
    use serde_json::json;

    fn test_scope(dataset_id: &str, generation: &str) -> OperationalScope {
        OperationalScope {
            v: 1,
            dataset_id: dataset_id.to_string(),
            dataset_generation: generation.to_string(),
            period: OperationalPeriod {
                start: "2026-12-01".to_string(),
                end: "2026-12-04".to_string(),
                timezone: "Africa/Tunis".to_string(),
            },
            comparison: OperationalComparison {
                rule: "none".to_string(),
                start: None,
                end: None,
            },
            population: "Toutes les transactions".to_string(),
            filters: Vec::new(),
            spec_fingerprint: "sha256_spec_test".to_string(),
            metric_variants: BTreeMap::new(),
        }
    }

    fn setup_duckdb_with_dataset(dir: &std::path::Path) -> (DuckDbManager, String) {
        let mut mgr =
            DuckDbManager::new(dir.to_path_buf(), "test-secret-012345678901234567890123").unwrap();
        let ds = mgr.upsert_registered_dataset(RegisteredDataset {
            id: "ds_ops".into(),
            display_name: "ops.csv".into(),
            view_name: "ds_ops".into(),
            source_path: "/tmp/ops.csv".into(),
            cache_path: "/tmp/ops.parquet".into(),
            source_format: "csv".into(),
            row_count: 3,
            columns: vec![],
            created_at: "1".into(),
            updated_at: "1".into(),
            generation: String::new(),
        });
        mgr.conn
            .execute_batch(
                "CREATE TABLE ds_ops (canal VARCHAR, ok BIGINT, total BIGINT);
                 INSERT INTO ds_ops VALUES ('USSD', 80, 100), ('APP', 0, 0), ('WEB', 45, 50);",
            )
            .unwrap();
        (mgr, ds.generation)
    }

    fn sample_recipe(
        scope: OperationalScope,
        metric_id: &str,
        variant: &str,
        sql: &str,
    ) -> MetricRecipeInput {
        MetricRecipeInput {
            handle: None,
            metric_id: metric_id.to_string(),
            variant: variant.to_string(),
            definition_fingerprint: format!("fp_{metric_id}_{variant}"),
            label_fr: "Taux de succès".to_string(),
            unit: "ratio".to_string(),
            currency_code: None,
            population: "Transactions réseau".to_string(),
            denominator: Some("Volume total".to_string()),
            exclusions: vec!["Transactions annulées".to_string()],
            dimensions: vec![MetricDimensionDescriptor {
                id: "business-channel".to_string(),
                label_fr: "Canal métier".to_string(),
                kind: "business-channel".to_string(),
            }],
            dimension_id: Some("business-channel".to_string()),
            sql: sql.to_string(),
            params: vec![],
            fields: vec![
                VerifiedResultField {
                    id: "canal".to_string(),
                    label_fr: "Canal métier".to_string(),
                    unit: "category".to_string(),
                    role: "dimension".to_string(),
                },
                VerifiedResultField {
                    id: "success_rate".to_string(),
                    label_fr: "Taux de succès".to_string(),
                    unit: "ratio".to_string(),
                    role: "measure".to_string(),
                },
            ],
            zero_denominator_rule: Some("null-with-reason".to_string()),
            denominator_field_id: Some("total".to_string()),
            measure_field_id: Some("success_rate".to_string()),
            variant_candidates: vec![],
            scope,
        }
    }

    #[test]
    fn registration_rejects_non_select_multi_statement_and_stale_generation() {
        let dir = std::env::temp_dir().join(format!("dn-ops-reg-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let (duckdb, generation) = setup_duckdb_with_dataset(&dir);
        let mut reg = TurnRecipeRegistry::default();

        // Non-SELECT rejected
        let scope = test_scope("ds_ops", &generation);
        let err = reg
            .register_turn_recipes(
                RegisterTurnRecipesInput {
                    conversation_id: "c1".into(),
                    turn_id: "t1".into(),
                    scope_revision: 1,
                    scope: scope.clone(),
                    recipes: vec![sample_recipe(
                        scope.clone(),
                        "volume",
                        "kpi-normalized",
                        "DROP TABLE ds_ops",
                    )],
                },
                &duckdb,
            )
            .unwrap_err();
        assert!(!err.is_empty());

        // Multi-statement rejected
        let err = reg
            .register_turn_recipes(
                RegisterTurnRecipesInput {
                    conversation_id: "c1".into(),
                    turn_id: "t1".into(),
                    scope_revision: 1,
                    scope: scope.clone(),
                    recipes: vec![sample_recipe(
                        scope.clone(),
                        "volume",
                        "kpi-normalized",
                        "SELECT 1; SELECT 2",
                    )],
                },
                &duckdb,
            )
            .unwrap_err();
        assert!(!err.is_empty());

        // Mismatched generation rejected
        let stale_scope = test_scope("ds_ops", "gen_wrong");
        let err = reg
            .register_turn_recipes(
                RegisterTurnRecipesInput {
                    conversation_id: "c1".into(),
                    turn_id: "t1".into(),
                    scope_revision: 1,
                    scope: stale_scope.clone(),
                    recipes: vec![sample_recipe(
                        stale_scope,
                        "volume",
                        "kpi-normalized",
                        "SELECT COUNT(*) AS n FROM ds_ops",
                    )],
                },
                &duckdb,
            )
            .unwrap_err();
        assert!(err.contains("stale-generation"));

        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn evaluate_handles_zero_denominator_reuse_unknown_metric_unsupported_dim_and_stale_gen() {
        let dir = std::env::temp_dir().join(format!("dn-ops-eval-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let (mut duckdb, generation) = setup_duckdb_with_dataset(&dir);
        let chat_db = open_chat_db(&dir).unwrap();
        let mut reg = TurnRecipeRegistry::default();

        let scope = test_scope("ds_ops", &generation);
        let sql = "SELECT canal, total, CASE WHEN total = 0 THEN 0.0 ELSE CAST(ok AS DOUBLE) / total END AS success_rate FROM ds_ops ORDER BY canal";
        let res = reg
            .register_turn_recipes(
                RegisterTurnRecipesInput {
                    conversation_id: "c1".into(),
                    turn_id: "t1".into(),
                    scope_revision: 1,
                    scope: scope.clone(),
                    recipes: vec![sample_recipe(
                        scope.clone(),
                        "success-rate",
                        "kpi-normalized",
                        sql,
                    )],
                },
                &duckdb,
            )
            .unwrap();
        let handle = res.handles[0].clone();
        assert!(handle.starts_with("m_"));

        // Unknown handle
        let err = evaluate_registered_metric(
            &reg,
            "c1",
            Some("t1"),
            EvaluateMetricRequest {
                metric: "m_unknown".into(),
                dimension: None,
                compare: None,
                sort: None,
                limit: None,
            },
            &duckdb,
            &chat_db,
        )
        .unwrap_err();
        assert_eq!(err.code, "unknown-metric");

        // Unsupported dimension
        let err = evaluate_registered_metric(
            &reg,
            "c1",
            Some("t1"),
            EvaluateMetricRequest {
                metric: handle.clone(),
                dimension: Some("raw-column-x".into()),
                compare: None,
                sort: None,
                limit: None,
            },
            &duckdb,
            &chat_db,
        )
        .unwrap_err();
        assert_eq!(err.code, "unsupported-dimension");

        // Valid evaluation with zero-denominator -> APP must be null, never 0, with completeness reason
        let eval1 = evaluate_registered_metric(
            &reg,
            "c1",
            Some("t1"),
            EvaluateMetricRequest {
                metric: handle.clone(),
                dimension: Some("business-channel".into()),
                compare: None,
                sort: Some("desc".into()),
                limit: Some(10),
            },
            &duckdb,
            &chat_db,
        )
        .unwrap();
        assert!(eval1.result_id.starts_with("r_"));
        assert!(!eval1.completeness.complete);
        assert_eq!(
            eval1.completeness.reason.as_deref(),
            Some("zero-denominator")
        );
        let app_row = eval1
            .rows
            .iter()
            .find(|r| r.get("canal") == Some(&json!("APP")))
            .unwrap();
        assert_eq!(app_row.get("success_rate"), Some(&Value::Null));

        // Identical request reuses existing persisted result_id
        let eval2 = evaluate_registered_metric(
            &reg,
            "c1",
            Some("t1"),
            EvaluateMetricRequest {
                metric: handle.clone(),
                dimension: Some("business-channel".into()),
                compare: None,
                sort: None,
                limit: Some(10),
            },
            &duckdb,
            &chat_db,
        )
        .unwrap();
        assert_eq!(eval1.result_id, eval2.result_id);

        // Replacing dataset changes generation -> stale-generation error
        let replaced = duckdb.upsert_registered_dataset(RegisteredDataset {
            id: "ds_ops".into(),
            display_name: "ops.csv".into(),
            view_name: "ds_ops".into(),
            source_path: "/tmp/ops.csv".into(),
            cache_path: "/tmp/ops.parquet".into(),
            source_format: "csv".into(),
            row_count: 3,
            columns: vec![],
            created_at: "1".into(),
            updated_at: "2".into(),
            generation: String::new(),
        });
        assert_ne!(replaced.generation, generation);

        let err = evaluate_registered_metric(
            &reg,
            "c1",
            Some("t1"),
            EvaluateMetricRequest {
                metric: handle,
                dimension: Some("business-channel".into()),
                compare: None,
                sort: None,
                limit: None,
            },
            &duckdb,
            &chat_db,
        )
        .unwrap_err();
        assert_eq!(err.code, "stale-generation");

        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn evaluate_returns_variant_required_with_french_definitions_when_ambiguous() {
        let dir = std::env::temp_dir().join(format!("dn-ops-var-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let (duckdb, generation) = setup_duckdb_with_dataset(&dir);
        let chat_db = open_chat_db(&dir).unwrap();
        let mut reg = TurnRecipeRegistry::default();

        let scope = test_scope("ds_ops", &generation);
        let mut r1 = sample_recipe(
            scope.clone(),
            "successful-amount",
            "kpi-normalized",
            "SELECT canal, total FROM ds_ops",
        );
        r1.label_fr = "Montant réussi".into();
        r1.unit = "currency".into();
        r1.variant_candidates = vec![
            MetricVariantCandidate {
                variant: "kpi-normalized".into(),
                label_fr: "Montant réussi (KPI normalisé)".into(),
                definition_fr: "Somme des montants réussis hors ajustements voucher.".into(),
            },
            MetricVariantCandidate {
                variant: "channel-voucher-aware".into(),
                label_fr: "Montant réussi (avec règles voucher par canal)".into(),
                definition_fr: "Somme des montants réussis incluant la règle voucher par canal."
                    .into(),
            },
        ];

        let registered = reg
            .register_turn_recipes(
                RegisterTurnRecipesInput {
                    conversation_id: "c1".into(),
                    turn_id: "t1".into(),
                    scope_revision: 1,
                    scope,
                    recipes: vec![r1],
                },
                &duckdb,
            )
            .unwrap();

        let err = evaluate_registered_metric(
            &reg,
            "c1",
            Some("t1"),
            EvaluateMetricRequest {
                metric: registered.handles[0].clone(),
                dimension: Some("business-channel".into()),
                compare: None,
                sort: None,
                limit: None,
            },
            &duckdb,
            &chat_db,
        )
        .unwrap_err();

        assert_eq!(err.code, "variant-required");
        assert_eq!(err.variants.len(), 2);
        assert!(err.variants[0].definition_fr.contains("voucher"));
        assert!(err.hint_fr.contains("request_clarification"));

        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn make_chart_v2_validates_verified_result_mixed_units_truncation_synthetic_and_legacy() {
        let dir = std::env::temp_dir().join(format!("dn-ops-chart-v2-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let (duckdb, generation) = setup_duckdb_with_dataset(&dir);
        let chat_db = open_chat_db(&dir).unwrap();

        let multi_unit_fields = vec![
            VerifiedResultField {
                id: "business-channel".into(),
                label_fr: "Canal métier".into(),
                unit: "category".into(),
                role: "dimension".into(),
            },
            VerifiedResultField {
                id: "successful-amount".into(),
                label_fr: "Montant réussi".into(),
                unit: "currency".into(),
                role: "measure".into(),
            },
            VerifiedResultField {
                id: "volume".into(),
                label_fr: "Volume".into(),
                unit: "count".into(),
                role: "measure".into(),
            },
        ];

        // 1) Non-truncated verified result -> valid chart payload
        let complete_res = insert_or_reuse_analysis_result(
            &chat_db,
            InsertAnalysisResultInput {
                source_kind: "verified-metric".into(),
                metric_id: Some("successful-amount".into()),
                metric_variant: Some("channel-voucher-aware".into()),
                definition_fingerprint: Some("fp_chart_ok".into()),
                dimension_id: Some("business-channel".into()),
                scope: json!({"v": 1, "k": "complete"}),
                fields: multi_unit_fields.clone(),
                rows: vec![],
                row_count_total: 0,
                completeness: ResultCompleteness::default(),
                query_text: "SELECT 1".into(),
            },
        )
        .unwrap();

        let valid_payload = validate_result_linked_chart(
            &json!({
                "result": complete_res.id,
                "x": "business-channel",
                "y": ["successful-amount"],
                "chart_type": "bar",
                "title": "Montant réussi par canal métier",
                "sort": "desc",
                "limit": 5
            }),
            &chat_db,
        )
        .unwrap();
        assert_eq!(valid_payload.source_kind, "verified-result");
        assert_eq!(valid_payload.result_id, complete_res.id);
        assert_eq!(valid_payload.x, "business-channel");
        assert_eq!(valid_payload.y, vec!["successful-amount".to_string()]);
        assert_eq!(valid_payload.chart_type, "bar");
        assert_eq!(valid_payload.sort.as_deref(), Some("desc"));
        assert_eq!(valid_payload.limit, Some(5));

        // 2) Mixed units across y measures -> rejected with French corrective hint
        let mixed_err = validate_result_linked_chart(
            &json!({
                "result": complete_res.id,
                "x": "business-channel",
                "y": ["successful-amount", "volume"],
                "chart_type": "bar",
                "title": "Montant et volume"
            }),
            &chat_db,
        )
        .unwrap_err();
        assert_eq!(mixed_err.code, "mixed-units");
        assert!(mixed_err.hint_fr.contains("deux graphiques"));

        // 3) Truncated result with sort or limit -> needs-new-result
        let truncated_res = insert_or_reuse_analysis_result(
            &chat_db,
            InsertAnalysisResultInput {
                source_kind: "verified-metric".into(),
                metric_id: Some("successful-amount".into()),
                metric_variant: Some("channel-voucher-aware".into()),
                definition_fingerprint: Some("fp_chart_trunc".into()),
                dimension_id: Some("business-channel".into()),
                scope: json!({"v": 1, "k": "trunc"}),
                fields: multi_unit_fields,
                rows: vec![],
                row_count_total: 600,
                completeness: ResultCompleteness::default(),
                query_text: "SELECT 1".into(),
            },
        )
        .unwrap();
        assert!(truncated_res.truncated);

        let trunc_err = validate_result_linked_chart(
            &json!({
                "result": truncated_res.id,
                "x": "business-channel",
                "y": ["successful-amount"],
                "chart_type": "bar",
                "title": "Top 5 canaux",
                "sort": "desc",
                "limit": 5
            }),
            &chat_db,
        )
        .unwrap_err();
        assert_eq!(trunc_err.code, "needs-new-result");

        // Truncated result WITHOUT sort or limit is allowed
        let trunc_ok = validate_result_linked_chart(
            &json!({
                "result": truncated_res.id,
                "x": "business-channel",
                "y": ["successful-amount"],
                "chart_type": "bar",
                "title": "Aperçu des canaux"
            }),
            &chat_db,
        )
        .unwrap();
        assert_eq!(trunc_ok.source_kind, "verified-result");

        // 4) Explicit synthetic chart -> sourceKind = "explicit-synthetic" & illustrative = true
        let synth = validate_explicit_synthetic_chart(&json!({
            "chart_type": "bar",
            "title": "Exemple illustratif",
            "data": [{"label": "A", "value": 10}, {"label": "B", "value": 20}]
        }))
        .unwrap();
        assert_eq!(synth["sourceKind"], "explicit-synthetic");
        assert_eq!(synth["illustrative"], true);

        // 5) Legacy form allowed when no metric catalog is registered, blocked when active
        let mut reg = TurnRecipeRegistry::default();
        assert!(check_legacy_chart_allowed(&reg, "c_legacy", Some("t1")).is_ok());

        let scope = test_scope("ds_ops", &generation);
        reg.register_turn_recipes(
            RegisterTurnRecipesInput {
                conversation_id: "c_legacy".into(),
                turn_id: "t1".into(),
                scope_revision: 1,
                scope: scope.clone(),
                recipes: vec![sample_recipe(
                    scope,
                    "volume",
                    "kpi-normalized",
                    "SELECT canal, total FROM ds_ops",
                )],
            },
            &duckdb,
        )
        .unwrap();
        let legacy_err = check_legacy_chart_allowed(&reg, "c_legacy", Some("t1")).unwrap_err();
        assert_eq!(legacy_err.code, "legacy-chart-disabled");
        assert!(legacy_err.hint_fr.contains("evaluate_metric"));

        let _ = std::fs::remove_dir_all(dir);
    }
}
