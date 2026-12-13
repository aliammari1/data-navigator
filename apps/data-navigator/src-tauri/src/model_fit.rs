use crate::state::AppState;
use llmfit_core::{FitLevel, ModelDatabase, ModelFit, SystemSpecs, UseCase};
use serde::Serialize;
use tauri::State;
use ts_rs::TS;

#[derive(Debug, Serialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct ModelFitRecommendation {
    pub name: String,
    pub provider: String,
    pub parameter_count: String,
    pub best_quant: String,
    pub fit_level: String,
    pub run_mode: String,
    pub estimated_tps: f64,
    pub score: f64,
    pub memory_required_gb: f64,
    pub memory_available_gb: f64,
    pub utilization_pct: f64,
    pub effective_context_length: u32,
    pub use_case: String,
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct HardwareProfileSummary {
    pub total_ram_gb: f64,
    pub available_ram_gb: f64,
    pub cpu_cores: usize,
    pub cpu_name: String,
    pub has_gpu: bool,
    pub gpu_name: Option<String>,
    pub gpu_vram_gb: Option<f64>,
    pub backend: String,
    pub unified_memory: bool,
}

fn summarize_specs(specs: &SystemSpecs) -> HardwareProfileSummary {
    HardwareProfileSummary {
        total_ram_gb: specs.total_ram_gb,
        available_ram_gb: specs.available_ram_gb,
        cpu_cores: specs.total_cpu_cores,
        cpu_name: specs.cpu_name.clone(),
        has_gpu: specs.has_gpu,
        gpu_name: specs.gpu_name.clone(),
        gpu_vram_gb: specs.gpu_vram_gb,
        backend: format!("{:?}", specs.backend),
        unified_memory: specs.unified_memory,
    }
}

fn parse_use_case(raw: &str) -> Option<UseCase> {
    match raw.trim().to_lowercase().as_str() {
        "general" => Some(UseCase::General),
        "coding" | "code" | "sql" => Some(UseCase::Coding),
        "reasoning" => Some(UseCase::Reasoning),
        "chat" => Some(UseCase::Chat),
        "multimodal" | "vision" => Some(UseCase::Multimodal),
        "embedding" | "embeddings" => Some(UseCase::Embedding),
        _ => None,
    }
}

/// Detect local CPU/RAM/GPU/VRAM/backend 100% offline with zero telemetry via `llmfit-core`.
#[tauri::command]
pub async fn models_hardware_profile(
    state: State<'_, AppState>,
) -> Result<HardwareProfileSummary, String> {
    state.ensure_unlocked()?;
    // Hardware probing can stall; keep it off the main thread (as scrypt in auth.rs).
    tokio::task::spawn_blocking(|| summarize_specs(&SystemSpecs::detect()))
        .await
        .map_err(|e| e.to_string())
}

/// Score & rank the best runnable local models for this machine via `llmfit-core`.
#[tauri::command]
pub async fn models_recommend_fit(
    use_case: Option<String>,
    limit: Option<usize>,
    state: State<'_, AppState>,
) -> Result<Vec<ModelFitRecommendation>, String> {
    state.ensure_unlocked()?;
    let target_uc = match use_case
        .as_deref()
        .map(str::trim)
        .filter(|raw| !raw.is_empty())
    {
        Some(raw) => Some(parse_use_case(raw).ok_or_else(|| {
            format!(
                "Unknown use case: {raw}. Allowed: general, coding, reasoning, chat, multimodal, embedding."
            )
        })?),
        None => None,
    };
    let cap = limit.unwrap_or(12).clamp(1, 50);

    // Detection + scoring probe hardware and the model DB; keep off the main thread.
    tokio::task::spawn_blocking(move || {
        let specs = SystemSpecs::detect();
        let db = ModelDatabase::new();

        let mut fits: Vec<ModelFit> = db
            .get_all_models()
            .iter()
            .map(|m| ModelFit::analyze(m, &specs))
            .filter(|f| f.fit_level != FitLevel::TooTight)
            .filter(|f| target_uc.is_none_or(|uc| f.use_case == uc))
            .filter(|f| f.score.is_finite())
            .collect();

        // total_cmp gives a total order even for exotic scores; non-finite
        // scores were filtered above (partial_cmp+Equal on NaN would break
        // the sort contract and can panic in debug / abort in release).
        fits.sort_by(|a, b| b.score.total_cmp(&a.score));

        fits.into_iter()
            .take(cap)
            .map(|f| ModelFitRecommendation {
                name: f.model.name,
                provider: f.model.provider,
                parameter_count: f.model.parameter_count,
                best_quant: f.best_quant,
                fit_level: format!("{:?}", f.fit_level),
                run_mode: format!("{:?}", f.run_mode),
                estimated_tps: (f.estimated_tps * 10.0).round() / 10.0,
                score: (f.score * 10.0).round() / 10.0,
                memory_required_gb: (f.memory_required_gb * 100.0).round() / 100.0,
                memory_available_gb: (f.memory_available_gb * 100.0).round() / 100.0,
                utilization_pct: (f.utilization_pct * 10.0).round() / 10.0,
                effective_context_length: f.effective_context_length,
                use_case: format!("{:?}", f.use_case),
            })
            .collect()
    })
    .await
    .map_err(|e| e.to_string())
}
