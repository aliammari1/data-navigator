use ts_rs::TS;
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use std::path::{Component, Path, PathBuf};
use tauri::State;
use tauri_plugin_dialog::{DialogExt, FilePath};

/// Resolve a user-provided relative or absolute path strictly inside `base_dir`,
/// canonicalizing symlinks on existing ancestors to avoid false rejections while
/// preventing any `..` traversal escape.
pub fn resolve_contained_path(base_dir: &Path, target: &str) -> Result<PathBuf, String> {
    let canonical_base = std::fs::canonicalize(base_dir).unwrap_or_else(|_| base_dir.to_path_buf());
    let raw = Path::new(target);
    let candidate = if raw.is_absolute() {
        raw.to_path_buf()
    } else {
        canonical_base.join(raw)
    };

    // Normalize lexical components and check canonical ancestor
    let mut normalized = PathBuf::new();
    for comp in candidate.components() {
        match comp {
            Component::ParentDir => {
                if !normalized.pop() {
                    return Err(
                        "Path traversal outside managed data directory is forbidden.".into(),
                    );
                }
            }
            Component::CurDir => {}
            other => normalized.push(other),
        }
    }

    // Walk upward to the deepest existing ancestor and canonicalize it to defeat
    // symlink traversal even across multi-level non-existent paths.
    let mut existing = normalized.clone();
    let mut tail: Vec<std::ffi::OsString> = Vec::new();
    while !existing.exists() {
        let Some(name) = existing.file_name() else {
            break;
        };
        tail.push(name.to_os_string());
        if !existing.pop() {
            break;
        }
    }
    let mut resolved = if existing.exists() {
        std::fs::canonicalize(&existing).map_err(|e| e.to_string())?
    } else {
        existing
    };
    for part in tail.into_iter().rev() {
        resolved.push(part);
    }

    if !resolved.starts_with(&canonical_base) {
        return Err(format!(
            "Refusing to access unmanaged path outside data directory: {}",
            resolved.display()
        ));
    }
    Ok(resolved)
}

/// Reserved top-level directories and hidden files inside `data_dir` that must not be
/// modified or deleted via generic renderer `fs_*` IPC commands.
const RESERVED_DATA_SUBDIRS: &[&str] = &["databases", "bin", "pyodide", "models"];

fn resolve_non_reserved_data_path(base_dir: &Path, target: &str) -> Result<PathBuf, String> {
    let canonical_base = std::fs::canonicalize(base_dir).unwrap_or_else(|_| base_dir.to_path_buf());
    let resolved = resolve_contained_path(base_dir, target)?;
    if let Ok(rel) = resolved.strip_prefix(&canonical_base) {
        if let Some(Component::Normal(first)) = rel.components().next() {
            let name = first.to_string_lossy();
            if name.starts_with('.') || RESERVED_DATA_SUBDIRS.contains(&name.as_ref()) {
                return Err(format!(
                    "Access to protected internal directory or file '{name}' is forbidden."
                ));
            }
        }
    }
    Ok(resolved)
}

/// Normalize a user-chosen save path by canonicalizing its existing parent directory.
pub fn normalize_save_path(raw: &str) -> Result<PathBuf, String> {
    let p = Path::new(raw);
    let file_name = p
        .file_name()
        .ok_or_else(|| "Invalid save target path.".to_string())?;
    let parent = p
        .parent()
        .filter(|par| !par.as_os_str().is_empty())
        .ok_or_else(|| "Save target path must include a directory.".to_string())?;
    let canonical_parent = std::fs::canonicalize(parent)
        .map_err(|e| format!("Save target directory does not exist: {e}"))?;
    Ok(canonical_parent.join(file_name))
}

/// Verify that an export destination is either inside `data_dir` (non-reserved) or
/// was explicitly chosen by the user in `fs_save_dialog` (consumed once used).
pub fn verify_save_target_allowed(state: &AppState, target: &str) -> Result<PathBuf, String> {
    if let Ok(contained) = resolve_non_reserved_data_path(&state.data_dir, target) {
        return Ok(contained);
    }
    let normalized = normalize_save_path(target)?;
    let mut granted = state
        .granted_save_paths
        .lock()
        .map_err(|_| "Granted save paths lock poisoned".to_string())?;
    if granted.remove(&normalized) {
        return Ok(normalized);
    }
    Err(format!(
        "Refusing to write to unapproved path '{target}'. Select a destination via the native Save dialog."
    ))
}

/// Verify that a write destination is either inside `data_dir` (non-reserved), was
/// explicitly chosen by the user in `fs_save_dialog` (consumed once used), or is a
/// file the user opened in the native Open dialog (kept for the session, e.g. while
/// editing an existing document).
pub fn verify_write_target_allowed(state: &AppState, target: &str) -> Result<PathBuf, String> {
    if let Ok(contained) = resolve_non_reserved_data_path(&state.data_dir, target) {
        return Ok(contained);
    }
    let normalized = normalize_save_path(target)?;
    {
        let mut granted = state
            .granted_save_paths
            .lock()
            .map_err(|_| "Granted save paths lock poisoned".to_string())?;
        if granted.remove(&normalized) {
            return Ok(normalized);
        }
    }
    let opened = state
        .granted_paths
        .lock()
        .map_err(|_| "Granted paths lock poisoned".to_string())?;
    if opened.contains(&normalized) {
        return Ok(normalized);
    }
    Err(format!(
        "Refusing to write to unapproved path '{target}'. Select a destination via the native Save dialog."
    ))
}

#[tauri::command]
pub fn fs_get_data_dir(state: State<'_, AppState>) -> Result<String, String> {
    state.ensure_unlocked()?;
    Ok(state.data_dir.to_string_lossy().to_string())
}

#[tauri::command]
pub fn fs_read_file(file_path: String, state: State<'_, AppState>) -> Result<Vec<u8>, String> {
    state.ensure_unlocked()?;
    let safe = resolve_non_reserved_data_path(&state.data_dir, &file_path)?;
    std::fs::read(&safe).map_err(|e| format!("Failed to read file: {e}"))
}

#[tauri::command]
pub fn fs_write_file(
    file_path: String,
    data: Vec<u8>,
    state: State<'_, AppState>,
) -> Result<String, String> {
    state.ensure_unlocked()?;
    let safe = verify_write_target_allowed(&state, &file_path)?;
    if let Some(parent) = safe.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    std::fs::write(&safe, &data).map_err(|e| format!("Failed to write file: {e}"))?;
    Ok(safe.to_string_lossy().to_string())
}

#[tauri::command]
pub fn fs_delete_file(file_path: String, state: State<'_, AppState>) -> Result<(), String> {
    state.ensure_unlocked()?;
    let safe = resolve_non_reserved_data_path(&state.data_dir, &file_path)?;
    if safe.exists() {
        std::fs::remove_file(&safe).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn fs_file_exists(file_path: String, state: State<'_, AppState>) -> Result<bool, String> {
    state.ensure_unlocked()?;
    let safe = resolve_contained_path(&state.data_dir, &file_path)?;
    Ok(safe.exists())
}

#[tauri::command]
pub fn fs_list_files(
    dir: Option<String>,
    state: State<'_, AppState>,
) -> Result<Vec<String>, String> {
    state.ensure_unlocked()?;
    let safe = match dir {
        Some(d) if !d.is_empty() => resolve_contained_path(&state.data_dir, &d)?,
        _ => state.data_dir.clone(),
    };
    if !safe.exists() {
        return Ok(Vec::new());
    }
    let mut out = Vec::new();
    for entry in std::fs::read_dir(&safe)
        .map_err(|e| e.to_string())?
        .flatten()
    {
        out.push(entry.file_name().to_string_lossy().to_string());
    }
    out.sort();
    Ok(out)
}

fn collect_recursive(root: &Path, dir: &Path, out: &mut Vec<String>) {
    if let Ok(entries) = std::fs::read_dir(dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if let Ok(canon) = path.canonicalize() {
                if !canon.starts_with(root) {
                    continue;
                }
                if canon.is_dir() {
                    collect_recursive(root, &canon, out);
                } else {
                    out.push(canon.to_string_lossy().to_string());
                }
            }
        }
    }
}

#[tauri::command]
pub fn fs_list_files_recursive(
    dir: String,
    state: State<'_, AppState>,
) -> Result<Vec<String>, String> {
    state.ensure_unlocked()?;
    let safe = if let Ok(p) = resolve_contained_path(&state.data_dir, &dir) {
        p
    } else {
        let canon = Path::new(&dir)
            .canonicalize()
            .map_err(|_| "Refusing to list inaccessible path".to_string())?;
        let granted = state
            .granted_paths
            .lock()
            .map_err(|_| "Granted paths lock poisoned".to_string())?;
        if !granted.iter().any(|g| canon.starts_with(g)) {
            return Err("Path traversal rejected: directory not granted".into());
        }
        canon
    };
    if !safe.exists() {
        return Ok(Vec::new());
    }
    let canon_root = safe.canonicalize().unwrap_or(safe);
    let mut out = Vec::new();
    collect_recursive(&canon_root, &canon_root, &mut out);
    out.sort();
    Ok(out)
}

#[derive(Debug, Deserialize, TS)]

#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase")]
pub struct DialogFilterInput {
    pub name: String,
    pub extensions: Vec<String>,
}

#[derive(Debug, Deserialize, TS)]

#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase")]
pub struct OpenDialogInput {
    pub title: Option<String>,
    pub filters: Option<Vec<DialogFilterInput>>,
    pub properties: Option<Vec<String>>,
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct OpenDialogResult {
    pub canceled: bool,
    pub file_paths: Vec<String>,
}

fn file_path_to_string(fp: FilePath) -> Option<String> {
    fp.into_path().ok().map(|p| p.to_string_lossy().to_string())
}

#[tauri::command]
pub async fn fs_open_dialog(
    app: tauri::AppHandle,
    options: Option<OpenDialogInput>,
    state: State<'_, AppState>,
) -> Result<OpenDialogResult, String> {
    state.ensure_unlocked()?;
    let opts = options.unwrap_or(OpenDialogInput {
        title: None,
        filters: None,
        properties: None,
    });
    let props = opts.properties.unwrap_or_default();
    let multi = props.iter().any(|p| p == "multiSelections");
    let pick_dir = props.iter().any(|p| p == "openDirectory");

    let mut builder = app.dialog().file();
    if let Some(title) = opts.title {
        builder = builder.set_title(title);
    }
    if let Some(filters) = opts.filters {
        for f in filters {
            let exts: Vec<&str> = f.extensions.iter().map(String::as_str).collect();
            builder = builder.add_filter(f.name, &exts);
        }
    }

    let (tx, rx) = tokio::sync::oneshot::channel::<Vec<String>>();
    if pick_dir {
        builder.pick_folder(move |res| {
            let paths = res.and_then(file_path_to_string).into_iter().collect();
            let _ = tx.send(paths);
        });
    } else if multi {
        builder.pick_files(move |res| {
            let paths = res
                .unwrap_or_default()
                .into_iter()
                .filter_map(file_path_to_string)
                .collect();
            let _ = tx.send(paths);
        });
    } else {
        builder.pick_file(move |res| {
            let paths = res.and_then(file_path_to_string).into_iter().collect();
            let _ = tx.send(paths);
        });
    }

    let file_paths = rx.await.unwrap_or_default();
    if !file_paths.is_empty() {
        if let Ok(mut granted) = state.granted_paths.lock() {
            for p in &file_paths {
                if let Ok(canon) = Path::new(p).canonicalize() {
                    granted.insert(canon);
                }
            }
        }
    }
    Ok(OpenDialogResult {
        canceled: file_paths.is_empty(),
        file_paths,
    })
}

#[derive(Debug, Deserialize, TS)]

#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase")]
pub struct SaveDialogInput {
    pub title: Option<String>,
    pub default_path: Option<String>,
    pub filters: Option<Vec<DialogFilterInput>>,
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct SaveDialogResult {
    pub canceled: bool,
    pub file_path: Option<String>,
}

#[tauri::command]
pub async fn fs_save_dialog(
    app: tauri::AppHandle,
    options: Option<SaveDialogInput>,
    state: State<'_, AppState>,
) -> Result<SaveDialogResult, String> {
    state.ensure_unlocked()?;
    let opts = options.unwrap_or(SaveDialogInput {
        title: None,
        default_path: None,
        filters: None,
    });
    let mut builder = app.dialog().file();
    if let Some(title) = opts.title {
        builder = builder.set_title(title);
    }
    if let Some(default_path) = opts.default_path {
        builder = builder.set_file_name(default_path);
    }
    if let Some(filters) = opts.filters {
        for f in filters {
            let exts: Vec<&str> = f.extensions.iter().map(String::as_str).collect();
            builder = builder.add_filter(f.name, &exts);
        }
    }

    let (tx, rx) = tokio::sync::oneshot::channel::<Option<String>>();
    builder.save_file(move |res| {
        let _ = tx.send(res.and_then(file_path_to_string));
    });

    let file_path = rx.await.unwrap_or(None);
    if let Some(ref chosen) = file_path {
        if let Ok(normalized) = normalize_save_path(chosen) {
            if let Ok(mut granted) = state.granted_save_paths.lock() {
                granted.insert(normalized);
            }
        }
    }
    Ok(SaveDialogResult {
        canceled: file_path.is_none(),
        file_path,
    })
}
