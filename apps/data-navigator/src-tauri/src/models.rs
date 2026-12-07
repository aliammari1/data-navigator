use ts_rs::TS;
use crate::state::AppState;
use futures_util::StreamExt;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{Emitter, State};
use tokio::io::AsyncWriteExt;

#[derive(Debug, Serialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct ModelPresenceEntry {
    pub key: String,
    pub file: String,
    pub present: bool,
    pub size_bytes: u64,
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct LocalModelInfo {
    pub id: String,
    pub present: bool,
    pub size_bytes: u64,
}

#[tauri::command]
pub fn models_list_presence(state: State<'_, AppState>) -> Result<Vec<ModelPresenceEntry>, String> {
    state.ensure_unlocked()?;
    let mut out = Vec::new();
    for lane in ["llm", "embed"] {
        let dir = state.models_dir.join(lane);
        if let Ok(entries) = std::fs::read_dir(&dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.extension().and_then(|e| e.to_str()) == Some("gguf") {
                    let name = entry.file_name().to_string_lossy().to_string();
                    let size = entry.metadata().map_or(0, |m| m.len());
                    out.push(ModelPresenceEntry {
                        key: name.clone(),
                        file: name,
                        present: true,
                        size_bytes: size,
                    });
                }
            }
        }
    }
    Ok(out)
}

#[tauri::command]
pub fn llama_list_models(state: State<'_, AppState>) -> Result<Vec<LocalModelInfo>, String> {
    state.ensure_unlocked()?;
    let dir = state.models_dir.join("llm");
    let mut out = Vec::new();
    if let Ok(entries) = std::fs::read_dir(&dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|e| e.to_str()) == Some("gguf") {
                let name = entry.file_name().to_string_lossy().to_string();
                let size = entry.metadata().map_or(0, |m| m.len());
                out.push(LocalModelInfo {
                    id: name,
                    present: true,
                    size_bytes: size,
                });
            }
        }
    }
    Ok(out)
}

const ALLOWED_MODEL_HOSTS: &[&str] = &[
    "huggingface.co",
    "hf.co",
    "cdn-lfs.huggingface.co",
    "cdn-lfs-us-1.huggingface.co",
];

fn is_allowed_model_url(parsed: &reqwest::Url) -> bool {
    if parsed.scheme() != "https" {
        return false;
    }
    let Some(host) = parsed.host_str() else {
        return false;
    };
    let lower = host.to_ascii_lowercase();
    if lower == "localhost"
        || lower.ends_with(".local")
        || lower.parse::<std::net::IpAddr>().is_ok()
    {
        return false;
    }
    ALLOWED_MODEL_HOSTS.contains(&lower.as_str())
        || lower.ends_with(".huggingface.co")
        || lower.ends_with(".hf.co")
}

#[tauri::command]
pub async fn models_download(
    app: tauri::AppHandle,
    key: String,
    url: String,
    expected_sha256: Option<String>,
    request_id: String,
    state: State<'_, AppState>,
) -> Result<String, String> {
    state.ensure_unlocked()?;
    state.ensure_online()?;
    if request_id.is_empty()
        || request_id.len() > 64
        || !request_id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        return Err("Invalid download request_id.".to_string());
    }
    let parsed_url = reqwest::Url::parse(&url).map_err(|e| format!("Invalid model URL: {e}"))?;
    if !is_allowed_model_url(&parsed_url) {
        return Err(
            "Model downloads are restricted to allowlisted HTTPS HuggingFace hosts.".to_string(),
        );
    }
    let expected = expected_sha256
        .map(|s| s.trim().to_string())
        .filter(|s| s.len() == 64 && s.chars().all(|c| c.is_ascii_hexdigit()))
        .ok_or_else(|| {
            "A valid 64-character SHA-256 checksum is required for model downloads.".to_string()
        })?;
    let safe_name = std::path::Path::new(&key)
        .file_name()
        .and_then(|n| n.to_str())
        .filter(|n| !n.is_empty() && !n.starts_with('.') && n.ends_with(".gguf"))
        .ok_or("Invalid model filename (must end with .gguf)")?
        .to_string();
    let dest_dir = state.models_dir.join("llm");
    std::fs::create_dir_all(&dest_dir).map_err(|e| e.to_string())?;
    let dest_path = dest_dir.join(&safe_name);
    let tmp_path = dest_dir.join(format!(".{safe_name}.{}.part", uuid::Uuid::new_v4()));

    let cancelled = Arc::new(AtomicBool::new(false));
    {
        let mut map = state
            .download_cancels
            .lock()
            .map_err(|_| "Lock poisoned".to_string())?;
        map.insert(request_id.clone(), cancelled.clone());
    }

    let client = reqwest::Client::builder()
        .https_only(true)
        .redirect(reqwest::redirect::Policy::custom(|attempt| {
            if attempt.previous().len() >= 5 {
                attempt.error("too many redirects")
            } else if is_allowed_model_url(attempt.url()) {
                attempt.follow()
            } else {
                attempt.error("redirect to disallowed model host blocked")
            }
        }))
        .build()
        .map_err(|e| e.to_string())?;

    let resp = client
        .get(parsed_url)
        .send()
        .await
        .map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        if let Ok(mut map) = state.download_cancels.lock() {
            map.remove(&request_id);
        }
        return Err(format!("Download failed with HTTP {}", resp.status()));
    }
    let total = resp.content_length().unwrap_or(0);
    let mut stream = resp.bytes_stream();
    let mut file = tokio::fs::File::create(&tmp_path)
        .await
        .map_err(|e| e.to_string())?;
    let mut hasher = Sha256::new();
    let mut received: u64 = 0;

    while let Some(chunk) = stream.next().await {
        if cancelled.load(Ordering::Relaxed) {
            let _ = tokio::fs::remove_file(&tmp_path).await;
            if let Ok(mut map) = state.download_cancels.lock() {
                map.remove(&request_id);
            }
            return Err("Download cancelled.".to_string());
        }
        let bytes = chunk.map_err(|e| e.to_string())?;
        hasher.update(&bytes);
        file.write_all(&bytes).await.map_err(|e| e.to_string())?;
        received += bytes.len() as u64;
        let _ = app.emit(
            "models:download-progress",
            serde_json::json!({
                "key": key,
                "requestId": request_id,
                "receivedBytes": received,
                "totalBytes": total,
            }),
        );
    }
    file.flush().await.map_err(|e| e.to_string())?;
    drop(file);

    let actual = hex::encode(hasher.finalize());
    if !actual.eq_ignore_ascii_case(&expected) {
        let _ = tokio::fs::remove_file(&tmp_path).await;
        if let Ok(mut map) = state.download_cancels.lock() {
            map.remove(&request_id);
        }
        return Err("SHA-256 checksum mismatch; downloaded file discarded.".to_string());
    }

    tokio::fs::rename(&tmp_path, &dest_path)
        .await
        .map_err(|e| e.to_string())?;
    if let Ok(mut map) = state.download_cancels.lock() {
        map.remove(&request_id);
    }
    Ok(dest_path.to_string_lossy().to_string())
}

#[tauri::command]
pub fn models_abort(request_id: String, state: State<'_, AppState>) -> Result<bool, String> {
    state.ensure_unlocked()?;
    let mut map = state
        .download_cancels
        .lock()
        .map_err(|_| "Lock poisoned".to_string())?;
    if let Some(flag) = map.remove(&request_id) {
        flag.store(true, Ordering::Relaxed);
        return Ok(true);
    }
    Ok(false)
}

#[tauri::command]
pub fn models_delete(key: String, state: State<'_, AppState>) -> Result<(), String> {
    state.ensure_unlocked()?;
    let safe_name = std::path::Path::new(&key)
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or("Invalid model filename")?;
    for lane in ["llm", "embed"] {
        let p = state.models_dir.join(lane).join(safe_name);
        if p.exists() {
            std::fs::remove_file(p).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}
