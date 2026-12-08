use crate::state::AppState;
use calamine::{Reader, open_workbook_auto};
use rust_xlsxwriter::{Format, Workbook};
use serde::Serialize;
use std::path::{Path, PathBuf};
use tauri::State;
use ts_rs::TS;

fn verify_excel_read_allowed(file_path: &str, state: &AppState) -> Result<PathBuf, String> {
    let canon = Path::new(file_path)
        .canonicalize()
        .map_err(|e| format!("Excel file not found: {e}"))?;
    if !canon.is_file() {
        return Err("Path is not a file.".into());
    }
    if let Ok(data_canon) = state.data_dir.canonicalize() {
        if canon.starts_with(&data_canon) {
            return Ok(canon);
        }
    }
    let granted = state
        .granted_paths
        .lock()
        .map_err(|_| "Granted paths lock poisoned".to_string())?;
    if granted.iter().any(|g| canon.starts_with(g)) {
        return Ok(canon);
    }
    Err("Refusing to read Excel file outside granted dialog selection or app data dir.".into())
}

#[tauri::command]
pub fn excel_list_sheets(
    file_path: String,
    state: State<'_, AppState>,
) -> Result<Vec<String>, String> {
    state.ensure_unlocked()?;
    let canon = verify_excel_read_allowed(&file_path, &state)?;
    let wb = open_workbook_auto(&canon).map_err(|e| format!("Failed to open workbook: {e}"))?;
    Ok(wb.sheet_names().clone())
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct ExcelExportResult {
    pub path: String,
    pub rows_written: u32,
}

/// Native Rust `.xlsx` export from any registered DuckDB dataset via `rust_xlsxwriter`.
#[tauri::command]
pub fn excel_export_dataset(
    dataset_id: String,
    target_path: String,
    state: State<'_, AppState>,
) -> Result<ExcelExportResult, String> {
    state.ensure_unlocked()?;
    let safe_target = crate::fs_ops::verify_save_target_allowed(&state, &target_path)?;
    let mgr = state
        .duckdb()?
        .lock()
        .map_err(|_| "DuckDB lock poisoned".to_string())?;
    let ds = mgr
        .datasets
        .get(&dataset_id)
        .ok_or_else(|| format!("Dataset not found: {dataset_id}"))?;
    let view = ds.view_name.clone();
    let sheet_title: String = ds
        .display_name
        .chars()
        .filter(|c| !matches!(c, '[' | ']' | ':' | '*' | '?' | '/' | '\\'))
        .take(31)
        .collect();

    let mut stmt = mgr
        .conn
        .prepare(&format!("SELECT * FROM \"{}\"", view.replace('"', "\"\"")))
        .map_err(|e| e.to_string())?;
    let mut rows = stmt.query([]).map_err(|e| e.to_string())?;
    let col_names: Vec<String> = rows
        .as_ref()
        .map(duckdb::Statement::column_names)
        .unwrap_or_default();

    let mut workbook = Workbook::new();
    let ws = workbook.add_worksheet();
    if !sheet_title.is_empty() {
        let _ = ws.set_name(&sheet_title);
    }

    let header_fmt = Format::new().set_bold();
    for (c, name) in col_names.iter().enumerate() {
        ws.write_string_with_format(0, c as u16, name, &header_fmt)
            .map_err(|e| e.to_string())?;
    }

    let mut row_idx: u32 = 1;
    while let Some(row) = rows.next().map_err(|e| e.to_string())? {
        if row_idx >= 1_048_575 {
            break; // Excel max rows per sheet
        }
        for c in 0..col_names.len() {
            let val: duckdb::types::Value = row.get(c).unwrap_or(duckdb::types::Value::Null);
            match val {
                duckdb::types::Value::Null => {}
                duckdb::types::Value::Boolean(b) => {
                    let _ = ws.write_boolean(row_idx, c as u16, b);
                }
                duckdb::types::Value::TinyInt(n) => {
                    let _ = ws.write_number(row_idx, c as u16, f64::from(n));
                }
                duckdb::types::Value::SmallInt(n) => {
                    let _ = ws.write_number(row_idx, c as u16, f64::from(n));
                }
                duckdb::types::Value::Int(n) => {
                    let _ = ws.write_number(row_idx, c as u16, f64::from(n));
                }
                duckdb::types::Value::BigInt(n) => {
                    let _ = ws.write_number(row_idx, c as u16, n as f64);
                }
                duckdb::types::Value::Float(f) => {
                    let _ = ws.write_number(row_idx, c as u16, f64::from(f));
                }
                duckdb::types::Value::Double(f) => {
                    let _ = ws.write_number(row_idx, c as u16, f);
                }
                duckdb::types::Value::Text(s) => {
                    let _ = ws.write_string(row_idx, c as u16, &s);
                }
                other => {
                    let _ = ws.write_string(row_idx, c as u16, format!("{other:?}"));
                }
            }
        }
        row_idx += 1;
    }

    if !col_names.is_empty() && row_idx > 1 {
        let _ = ws.autofilter(0, 0, row_idx - 1, (col_names.len() - 1) as u16);
    }
    workbook
        .save(&safe_target)
        .map_err(|e| format!("Failed to save .xlsx: {e}"))?;

    Ok(ExcelExportResult {
        path: safe_target.to_string_lossy().to_string(),
        rows_written: row_idx.saturating_sub(1),
    })
}

const MAX_SVG_INPUT_BYTES: usize = 4 * 1024 * 1024;

/// Pure-Rust SVG -> high-DPI PNG renderer via `resvg` (for offline executive reports).
#[tauri::command]
pub fn svg_render_to_png(
    svg: String,
    scale: Option<f32>,
    state: State<'_, AppState>,
) -> Result<tauri::ipc::Response, String> {
    state.ensure_unlocked()?;
    if svg.len() > MAX_SVG_INPUT_BYTES {
        return Err("SVG input exceeds maximum allowed size (4 MiB).".to_string());
    }
    let mut opt = resvg::usvg::Options::default();
    // Security: block local filesystem reads via `<image href="/path/...">` while keeping data: URIs.
    opt.image_href_resolver.resolve_string = Box::new(|_, _| None);
    let tree =
        resvg::usvg::Tree::from_str(&svg, &opt).map_err(|e| format!("Invalid SVG input: {e}"))?;
    let s = scale.unwrap_or(2.0).clamp(0.5, 4.0);
    let size = tree.size();
    let width = ((size.width() * s).ceil() as u32).clamp(1, 8192);
    let height = ((size.height() * s).ceil() as u32).clamp(1, 8192);
    let mut pixmap = resvg::tiny_skia::Pixmap::new(width, height)
        .ok_or_else(|| "Failed to allocate PNG pixmap".to_string())?;
    let transform = resvg::tiny_skia::Transform::from_scale(s, s);
    resvg::render(&tree, transform, &mut pixmap.as_mut());
    let png = pixmap
        .encode_png()
        .map_err(|e| format!("PNG encode failed: {e}"))?;
    Ok(tauri::ipc::Response::new(png))
}
