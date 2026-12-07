use ts_rs::TS;
use crate::fs_ops::resolve_contained_path;
use crate::state::AppState;
use serde::Serialize;
use std::path::Path;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{AppHandle, Emitter, State};

pub const PYODIDE_VERSION: &str = "0.27.5";
const PYODIDE_CDN_BASE: &str = "https://cdn.jsdelivr.net/pyodide/v0.27.5/full";

const REQUIRED_FILES: &[&str] = &[
    "pyodide.mjs",
    "pyodide.asm.js",
    "pyodide.asm.wasm",
    "python_stdlib.zip",
    "pyodide-lock.json",
];

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct PyodideStatus {
    pub ready: bool,
    pub version: String,
    pub install_path: String,
    pub installed_bytes: u64,
    pub total_bytes: u64,
    pub missing_files: Vec<String>,
    pub downloading: bool,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
struct PyodideProgressEvent {
    file: String,
    received: u64,
    total: u64,
}

fn compute_status(data_dir: &Path, downloading: bool) -> PyodideStatus {
    let dir = data_dir.join("pyodide");
    let mut installed_bytes = 0u64;
    let mut missing = Vec::new();
    for file in REQUIRED_FILES {
        let p = dir.join(file);
        match std::fs::metadata(&p) {
            Ok(meta) if meta.is_file() && meta.len() > 0 => {
                installed_bytes += meta.len();
            }
            _ => missing.push((*file).to_string()),
        }
    }
    PyodideStatus {
        ready: missing.is_empty(),
        version: PYODIDE_VERSION.to_string(),
        install_path: dir.to_string_lossy().to_string(),
        installed_bytes,
        total_bytes: installed_bytes,
        missing_files: missing,
        downloading,
    }
}

#[tauri::command]
pub fn pyodide_status(state: State<'_, AppState>) -> Result<PyodideStatus, String> {
    state.ensure_unlocked()?;
    let downloading = state
        .download_cancels
        .lock()
        .is_ok_and(|m| m.contains_key("__pyodide__"));
    Ok(compute_status(&state.data_dir, downloading))
}

#[tauri::command]
pub fn pyodide_version(state: State<'_, AppState>) -> Result<String, String> {
    state.ensure_unlocked()?;
    Ok(PYODIDE_VERSION.to_string())
}

#[tauri::command]
pub fn pyodide_cancel(state: State<'_, AppState>) -> Result<(), String> {
    state.ensure_unlocked()?;
    if let Ok(map) = state.download_cancels.lock() {
        if let Some(flag) = map.get("__pyodide__") {
            flag.store(true, Ordering::SeqCst);
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn pyodide_download(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<PyodideStatus, String> {
    state.ensure_unlocked()?;
    state.ensure_online()?;

    let dir = state.data_dir.join("pyodide");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;

    let cancel = Arc::new(AtomicBool::new(false));
    {
        let mut map = state
            .download_cancels
            .lock()
            .map_err(|_| "Download lock poisoned".to_string())?;
        map.insert("__pyodide__".to_string(), cancel.clone());
    }

    let client = reqwest::Client::builder()
        .https_only(true)
        .build()
        .map_err(|e| e.to_string())?;

    let mut result: Result<(), String> = Ok(());
    for file in REQUIRED_FILES {
        if cancel.load(Ordering::SeqCst) {
            result = Err("Pyodide download canceled".into());
            break;
        }
        let target = dir.join(file);
        if target.exists() && std::fs::metadata(&target).is_ok_and(|m| m.len() > 0) {
            continue;
        }
        let url = format!("{PYODIDE_CDN_BASE}/{file}");
        let resp = match client.get(&url).send().await {
            Ok(r) if r.status().is_success() => r,
            Ok(r) => {
                result = Err(format!("Failed to download {file}: HTTP {}", r.status()));
                break;
            }
            Err(e) => {
                result = Err(format!("Failed to download {file}: {e}"));
                break;
            }
        };
        let total = resp.content_length().unwrap_or(0);
        let bytes = match resp.bytes().await {
            Ok(b) => b,
            Err(e) => {
                result = Err(format!("Failed to read {file}: {e}"));
                break;
            }
        };
        if cancel.load(Ordering::SeqCst) {
            result = Err("Pyodide download canceled".into());
            break;
        }
        let tmp = dir.join(format!("{file}.tmp"));
        if let Err(e) = std::fs::write(&tmp, &bytes) {
            result = Err(e.to_string());
            break;
        }
        if let Err(e) = std::fs::rename(&tmp, &target) {
            let _ = std::fs::remove_file(&tmp);
            result = Err(e.to_string());
            break;
        }
        let _ = app.emit(
            "pyodide:progress",
            PyodideProgressEvent {
                file: (*file).to_string(),
                received: bytes.len() as u64,
                total: total.max(bytes.len() as u64),
            },
        );
    }

    if let Ok(mut map) = state.download_cancels.lock() {
        map.remove("__pyodide__");
    }

    result?;
    Ok(compute_status(&state.data_dir, false))
}

/// Custom `pyodide://host/<file>` protocol handler for the opaque-origin sandboxed iframe.
pub fn handle_pyodide_protocol(
    data_dir: &Path,
    request: tauri::http::Request<Vec<u8>>,
) -> tauri::http::Response<Vec<u8>> {
    let raw_path = request.uri().path().trim_start_matches('/');
    let pyodide_dir = data_dir.join("pyodide");

    let resolved = match resolve_contained_path(&pyodide_dir, raw_path) {
        Ok(p) if p.is_file() => p,
        _ => {
            return tauri::http::Response::builder()
                .status(404)
                .header("Access-Control-Allow-Origin", "*")
                .body(b"Not Found".to_vec())
                .unwrap_or_default();
        }
    };

    let Ok(bytes) = std::fs::read(&resolved) else {
        return tauri::http::Response::builder()
            .status(500)
            .header("Access-Control-Allow-Origin", "*")
            .body(b"Read Error".to_vec())
            .unwrap_or_default();
    };

    let mime = match resolved.extension().and_then(|e| e.to_str()).unwrap_or("") {
        "mjs" | "js" => "application/javascript; charset=utf-8",
        "wasm" => "application/wasm",
        "json" => "application/json; charset=utf-8",
        "zip" | "whl" => "application/zip",
        _ => "application/octet-stream",
    };

    tauri::http::Response::builder()
        .status(200)
        .header("Content-Type", mime)
        .header("Access-Control-Allow-Origin", "*")
        .header("Cache-Control", "public, max-age=31536000, immutable")
        .body(bytes)
        .unwrap_or_default()
}
