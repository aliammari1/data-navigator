use ts_rs::TS;
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::time::Instant;
use tauri::State;
use whisper_rs::{FullParams, SamplingStrategy, WhisperContext, WhisperContextParameters};

#[derive(Debug, Serialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct VoiceStatus {
    pub ready: bool,
    pub model_path: Option<String>,
    pub models_dir: String,
}

#[derive(Debug, Deserialize, TS)]

#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase")]
pub struct TranscribePcmInput {
    /// Mono 16 kHz PCM f32 audio samples.
    pub samples: Vec<f32>,
    pub language: Option<String>,
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct TranscribeResult {
    pub text: String,
    pub duration_ms: u64,
}

fn find_whisper_model(models_dir: &Path) -> Option<PathBuf> {
    let dir = models_dir.join("whisper");
    let entries = std::fs::read_dir(&dir).ok()?;
    for entry in entries.flatten() {
        let p = entry.path();
        if p.is_file() {
            if let Some(ext) = p.extension().and_then(|e| e.to_str()) {
                if ext.eq_ignore_ascii_case("bin") {
                    return Some(p);
                }
            }
        }
    }
    None
}

#[tauri::command]
pub fn voice_status(state: State<'_, AppState>) -> Result<VoiceStatus, String> {
    state.ensure_unlocked()?;
    let model = find_whisper_model(&state.models_dir);
    Ok(VoiceStatus {
        ready: model.is_some(),
        model_path: model.map(|p| p.to_string_lossy().to_string()),
        models_dir: state
            .models_dir
            .join("whisper")
            .to_string_lossy()
            .to_string(),
    })
}

/// 100% offline speech-to-text via `whisper-rs` (mono 16 kHz f32 PCM).
#[tauri::command]
pub fn voice_transcribe_pcm(
    input: TranscribePcmInput,
    state: State<'_, AppState>,
) -> Result<TranscribeResult, String> {
    state.ensure_unlocked()?;
    if input.samples.is_empty() {
        return Ok(TranscribeResult {
            text: String::new(),
            duration_ms: 0,
        });
    }
    let model_path = find_whisper_model(&state.models_dir).ok_or_else(|| {
        "No Whisper GGML model found under <models_dir>/whisper/*.bin".to_string()
    })?;

    let started = Instant::now();
    let ctx = WhisperContext::new_with_params(&model_path, WhisperContextParameters::default())
        .map_err(|e| format!("Failed to load Whisper model: {e}"))?;

    let mut wstate = ctx
        .create_state()
        .map_err(|e| format!("Failed to create Whisper state: {e}"))?;

    let mut params = FullParams::new(SamplingStrategy::Greedy { best_of: 1 });
    params.set_print_special(false);
    params.set_print_progress(false);
    params.set_print_realtime(false);
    params.set_print_timestamps(false);
    if let Some(lang) = input.language.as_deref().filter(|s| !s.is_empty()) {
        params.set_language(Some(lang));
    }

    wstate
        .full(params, &input.samples)
        .map_err(|e| format!("Whisper transcription failed: {e}"))?;

    let mut out = String::new();
    let n = wstate.full_n_segments();
    for i in 0..n {
        if let Some(seg) = wstate.get_segment(i) {
            if let Ok(text) = seg.to_str_lossy() {
                out.push_str(text.trim());
                out.push(' ');
            }
        }
    }

    Ok(TranscribeResult {
        text: out.trim().to_string(),
        duration_ms: started.elapsed().as_millis() as u64,
    })
}
