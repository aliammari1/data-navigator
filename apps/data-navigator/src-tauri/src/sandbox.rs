use crate::state::{AppState, RuntimeMode};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::time::{Duration, Instant};
use tauri::State;
use tokio::io::AsyncReadExt;
use tokio::process::Command;
use ts_rs::TS;

const ALLOWED_SANDBOX_IMAGES: &[&str] = &["microsandbox/python"];
const MAX_SANDBOX_OUTPUT_BYTES: u64 = 1024 * 1024;

#[derive(Debug, Serialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct SandboxStatus {
    pub available: bool,
    pub backend: String,
    pub binary_path: Option<String>,
    pub virtualization_available: bool,
}

#[derive(Debug, Deserialize, TS)]
#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase")]
pub struct SandboxRunInput {
    pub source: String,
    pub dataset_id: Option<String>,
    pub image: Option<String>,
    pub timeout_ms: Option<u64>,
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct SandboxRunResult {
    pub stdout: String,
    pub stderr: String,
    pub exit_code: i32,
    pub duration_ms: u64,
    pub timed_out: bool,
    pub backend: String,
}

/// Locate the bundled `msb` sidecar binary without trusting writable `data_dir` or `PATH`.
fn find_msb_binary(_data_dir: &Path) -> Option<PathBuf> {
    let exe = if cfg!(windows) { "msb.exe" } else { "msb" };
    let target_triple = if cfg!(target_os = "windows") {
        "msb-x86_64-pc-windows-msvc.exe"
    } else if cfg!(target_os = "macos") {
        if cfg!(target_arch = "aarch64") {
            "msb-aarch64-apple-darwin"
        } else {
            "msb-x86_64-apple-darwin"
        }
    } else if cfg!(target_arch = "aarch64") {
        "msb-aarch64-unknown-linux-gnu"
    } else {
        "msb-x86_64-unknown-linux-gnu"
    };
    if let Ok(cur_exe) = std::env::current_exe() {
        if let Some(dir) = cur_exe.parent() {
            for name in [exe, target_triple] {
                let candidate = dir.join(name);
                if candidate.is_file() {
                    return Some(candidate);
                }
            }
        }
    }
    #[cfg(debug_assertions)]
    {
        let dev_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("binaries");
        for name in [target_triple, exe] {
            let candidate = dev_dir.join(name);
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }
    None
}

fn has_hardware_virtualization() -> bool {
    #[cfg(target_os = "linux")]
    {
        Path::new("/dev/kvm").exists()
    }
    #[cfg(target_os = "macos")]
    {
        true
    }
    #[cfg(target_os = "windows")]
    {
        true
    }
    #[cfg(not(any(target_os = "linux", target_os = "macos", target_os = "windows")))]
    {
        false
    }
}

#[tauri::command]
pub fn sandbox_status(state: State<'_, AppState>) -> Result<SandboxStatus, String> {
    state.ensure_unlocked()?;
    let bin = find_msb_binary(&state.data_dir);
    let virt = has_hardware_virtualization();
    let available = bin.is_some() && virt;
    Ok(SandboxStatus {
        available,
        backend: if available {
            "microsandbox".to_string()
        } else {
            "pyodide-fallback".to_string()
        },
        binary_path: bin.map(|p| p.to_string_lossy().to_string()),
        virtualization_available: virt,
    })
}

/// Execute untrusted Python code inside a hardware-isolated `microsandbox` microVM
/// with guest networking disabled in Offline mode and optional read-only Parquet mount.
#[tauri::command]
pub async fn sandbox_run_python(
    input: SandboxRunInput,
    state: State<'_, AppState>,
) -> Result<SandboxRunResult, String> {
    state.ensure_unlocked()?;
    let bin = find_msb_binary(&state.data_dir).ok_or_else(|| {
        "microsandbox (msb) binary not installed; fall back to pyodide:// iframe.".to_string()
    })?;
    if !has_hardware_virtualization() {
        return Err(
            "Hardware virtualization (/dev/kvm) unavailable; fall back to pyodide://.".into(),
        );
    }

    let is_offline = state
        .runtime_mode
        .read()
        .map_or(true, |m| *m == RuntimeMode::Offline);

    let dataset_mount: Option<String> = if let Some(ds_id) = input.dataset_id.as_deref() {
        let mgr = state
            .duckdb()?
            .lock()
            .map_err(|_| "DuckDB lock poisoned".to_string())?;
        mgr.datasets
            .get(ds_id)
            .map(|d| format!("{}:/data/dataset.parquet:ro", d.cache_path))
    } else {
        None
    };

    let image = input
        .image
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "microsandbox/python".to_string());
    if image.starts_with('-') || !ALLOWED_SANDBOX_IMAGES.contains(&image.as_str()) {
        return Err(format!("Sandbox image '{image}' is not in the allowlist."));
    }

    let mut cmd = Command::new(&bin);
    cmd.kill_on_drop(true);
    cmd.arg("exe").arg(&image);
    if is_offline {
        cmd.arg("--network").arg("none");
    }
    if let Some(vol) = dataset_mount {
        cmd.arg("-v").arg(vol);
    }
    cmd.args(["--", "python3", "-c", &input.source])
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    let started = Instant::now();
    let timeout = Duration::from_millis(input.timeout_ms.unwrap_or(15_000).clamp(500, 120_000));
    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Failed to spawn microsandbox: {e}"))?;

    let stdout_pipe = child.stdout.take();
    let stderr_pipe = child.stderr.take();
    let run_fut = async {
        let out_fut = async move {
            let mut buf = Vec::new();
            if let Some(pipe) = stdout_pipe {
                let _ = pipe
                    .take(MAX_SANDBOX_OUTPUT_BYTES)
                    .read_to_end(&mut buf)
                    .await;
            }
            buf
        };
        let err_fut = async move {
            let mut buf = Vec::new();
            if let Some(pipe) = stderr_pipe {
                let _ = pipe
                    .take(MAX_SANDBOX_OUTPUT_BYTES)
                    .read_to_end(&mut buf)
                    .await;
            }
            buf
        };
        let (stdout_bytes, stderr_bytes, status) = tokio::join!(out_fut, err_fut, child.wait());
        status.map(|s| (stdout_bytes, stderr_bytes, s))
    };

    match tokio::time::timeout(timeout, run_fut).await {
        Ok(Ok((stdout_bytes, stderr_bytes, status))) => Ok(SandboxRunResult {
            stdout: String::from_utf8_lossy(&stdout_bytes).to_string(),
            stderr: String::from_utf8_lossy(&stderr_bytes).to_string(),
            exit_code: status.code().unwrap_or(-1),
            duration_ms: started.elapsed().as_millis() as u64,
            timed_out: false,
            backend: "microsandbox".to_string(),
        }),
        Ok(Err(e)) => Err(format!("microsandbox execution error: {e}")),
        Err(_) => Ok(SandboxRunResult {
            stdout: String::new(),
            stderr: format!(
                "microsandbox execution timed out after {} ms",
                timeout.as_millis()
            ),
            exit_code: -1,
            duration_ms: started.elapsed().as_millis() as u64,
            timed_out: true,
            backend: "microsandbox".to_string(),
        }),
    }
}
