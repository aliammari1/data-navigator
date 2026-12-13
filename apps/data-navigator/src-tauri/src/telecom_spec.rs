use crate::state::AppState;
use serde::Serialize;
use serde_json::Value as JsonValue;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use ts_rs::TS;

static SPEC_WRITE_LOCK: Mutex<()> = Mutex::new(());
use tauri::State;

const USER_SPEC_FILENAME: &str = "telecom-spec.config.yaml";
const MAX_YAML_BYTES: usize = 512_000;

/// Reject YAML anchor (`&name`) or alias (`*name`) directives to prevent billion-laughs expansion DoS.
fn has_yaml_anchors(raw: &str) -> bool {
    for line in raw.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with('#') {
            continue;
        }
        // Check token boundaries outside quoted strings (simple conservative check).
        let mut in_single = false;
        let mut in_double = false;
        let bytes = trimmed.as_bytes();
        for (i, &b) in bytes.iter().enumerate() {
            match b {
                b'\'' if !in_double => in_single = !in_single,
                b'"' if !in_single => in_double = !in_double,
                b'#' if !in_single && !in_double => break,
                b'&' | b'*' if !in_single && !in_double => {
                    let prev_ok =
                        i == 0 || matches!(bytes[i - 1], b' ' | b'\t' | b':' | b'[' | b',' | b'-');
                    let next_ok = bytes
                        .get(i + 1)
                        .is_some_and(|c| c.is_ascii_alphanumeric() || *c == b'_' || *c == b'-');
                    if prev_ok && next_ok {
                        return true;
                    }
                }
                _ => {}
            }
        }
    }
    false
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct TelecomSpecOverrideResponse {
    pub override_yaml: String,
    pub override_json: Option<JsonValue>,
    pub file_path: String,
    pub has_override: bool,
    pub parse_error: Option<String>,
}

fn spec_file_path(state: &AppState) -> PathBuf {
    state.data_dir.join(USER_SPEC_FILENAME)
}

fn atomic_write(path: &Path, content: &str) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let tmp = path.with_extension(format!("yaml.{}.tmp", uuid::Uuid::new_v4()));
    let result = (|| {
        use std::io::Write;
        let mut options = std::fs::OpenOptions::new();
        options.write(true).create_new(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            options.mode(0o600);
        }
        let mut file = options.open(&tmp).map_err(|e| e.to_string())?;
        file.write_all(content.as_bytes())
            .map_err(|e| e.to_string())?;
        file.sync_all().map_err(|e| e.to_string())?;
        std::fs::rename(&tmp, path).map_err(|e| e.to_string())
    })();
    if result.is_err() {
        let _ = std::fs::remove_file(&tmp);
    }
    result
}

fn read_override(path: &Path) -> Result<Option<String>, String> {
    let file = match std::fs::File::open(path) {
        Ok(file) => file,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(error.to_string()),
    };
    let mut raw = String::new();
    file.take((MAX_YAML_BYTES + 1) as u64)
        .read_to_string(&mut raw)
        .map_err(|e| e.to_string())?;
    if raw.len() > MAX_YAML_BYTES {
        return Err("Telecom spec YAML file exceeds 512 KB limit.".into());
    }
    Ok(Some(raw))
}

fn parse_override(raw: &str) -> Result<Option<JsonValue>, String> {
    if raw.len() > MAX_YAML_BYTES {
        return Err("Telecom spec YAML exceeds 512 KB limit.".into());
    }
    if has_yaml_anchors(raw) {
        return Err("YAML anchors and aliases are forbidden in telecom spec overrides.".into());
    }
    if raw.trim().is_empty() {
        return Ok(None);
    }
    let parsed: JsonValue =
        serde_yaml_ng::from_str(raw).map_err(|e| format!("YAML syntax error: {e}"))?;
    if !parsed.is_object() {
        return Err("Telecom spec overrides must be a YAML mapping.".into());
    }
    Ok(Some(parsed))
}

fn load_override(path: &Path) -> Result<TelecomSpecOverrideResponse, String> {
    let content = read_override(path)?;
    let has_override = content.is_some();
    let raw = content.unwrap_or_default();
    let parsed = parse_override(&raw);
    let (override_json, parse_error) = match parsed {
        Ok(value) => (value, None),
        Err(error) => (None, Some(error)),
    };
    Ok(TelecomSpecOverrideResponse {
        override_yaml: raw,
        override_json,
        file_path: path.to_string_lossy().to_string(),
        has_override,
        parse_error,
    })
}

// Compare the exact bytes last seen by the editor, including comments and whitespace.
// None means the file did not exist; an empty existing file is a different revision.
fn write_override(path: &Path, raw: Option<&str>, expected: Option<&str>) -> Result<(), String> {
    let _guard = SPEC_WRITE_LOCK.lock().map_err(|e| e.to_string())?;
    if read_override(path)?.as_deref() != expected {
        return Err("Le fichier a été modifié ailleurs. Rechargez-le avant d’enregistrer ; votre brouillon est conservé.".into());
    }
    if let Some(previous) = expected {
        atomic_write(&path.with_extension("yaml.bak"), previous)?;
    }
    // Check again after preparing the backup, before replacing/deleting the file.
    if read_override(path)?.as_deref() != expected {
        return Err("Le fichier a été modifié pendant l’enregistrement. Rechargez-le.".into());
    }
    if let Some(content) = raw {
        atomic_write(path, content)
    } else if expected.is_some() {
        std::fs::remove_file(path).map_err(|e| e.to_string())
    } else {
        Ok(())
    }
}

#[tauri::command]
pub fn telecom_spec_load(
    state: State<'_, AppState>,
) -> Result<TelecomSpecOverrideResponse, String> {
    state.ensure_unlocked()?;
    load_override(&spec_file_path(&state))
}

/// Parse without writing so the renderer can validate the merged domain schema before saving.
#[tauri::command]
pub fn telecom_spec_preview(
    raw_yaml: String,
    state: State<'_, AppState>,
) -> Result<Option<JsonValue>, String> {
    state.ensure_unlocked()?;
    parse_override(&raw_yaml)
}

#[tauri::command]
pub fn telecom_spec_save(
    raw_yaml: String,
    expected_yaml: Option<String>,
    state: State<'_, AppState>,
) -> Result<TelecomSpecOverrideResponse, String> {
    state.ensure_unlocked()?;
    parse_override(&raw_yaml)?;
    let path = spec_file_path(&state);
    // Keep the exact YAML, including comments. Only explicit Reset removes the file.
    write_override(&path, Some(&raw_yaml), expected_yaml.as_deref())?;
    load_override(&path)
}

#[tauri::command]
pub fn telecom_spec_reset(
    expected_yaml: Option<String>,
    state: State<'_, AppState>,
) -> Result<TelecomSpecOverrideResponse, String> {
    state.ensure_unlocked()?;
    let path = spec_file_path(&state);
    write_override(&path, None, expected_yaml.as_deref())?;
    load_override(&path)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stale_saves_and_resets_preserve_manual_edits() {
        let dir = std::env::temp_dir().join(format!("dn-spec-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join(USER_SPEC_FILENAME);
        let original = "# handwritten\nversion: original\n";
        write_override(&path, Some(original), None).unwrap();
        std::fs::write(&path, "version: external\n").unwrap();
        assert!(write_override(&path, Some("version: app"), Some(original)).is_err());
        assert!(write_override(&path, None, Some(original)).is_err());
        assert_eq!(
            read_override(&path).unwrap().as_deref(),
            Some("version: external\n")
        );
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn saves_preserve_yaml_and_reset_keeps_a_recoverable_backup() {
        let dir = std::env::temp_dir().join(format!("dn-spec-{}", uuid::Uuid::new_v4()));
        let path = dir.join(USER_SPEC_FILENAME);
        let raw = "# keep my comment\nversion: 'custom'\n";
        write_override(&path, Some(raw), None).unwrap();
        assert_eq!(load_override(&path).unwrap().override_yaml, raw);
        write_override(&path, None, Some(raw)).unwrap();
        assert_eq!(
            (
                path.exists(),
                std::fs::read_to_string(path.with_extension("yaml.bak")).unwrap()
            ),
            (false, raw.into())
        );
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn invalid_external_yaml_is_returned_for_repair_without_modification() {
        let dir = std::env::temp_dir().join(format!("dn-spec-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join(USER_SPEC_FILENAME);
        std::fs::write(&path, "dailyReport: [").unwrap();
        let response = load_override(&path).unwrap();
        assert!(response.parse_error.is_some());
        assert_eq!(response.override_yaml, "dailyReport: [");
        assert!(parse_override("- not a mapping").is_err());
        std::fs::remove_dir_all(dir).unwrap();
    }
}
