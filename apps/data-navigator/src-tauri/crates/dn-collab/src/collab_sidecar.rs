//! HTTP sidecar of the LAN hub: discovery payload, audit log and the code-gated file inbox.
//!
//! Behavior follows the Electron hub (`collab-hub-service.ts`, itself a port of `lan-server.mjs`):
//! `/lan/status` is public discovery data, `/lan/audit` and `GET /lan/files` need the pairing
//! code, `POST /lan/files` needs the FULL pairing code (the guest code never writes to disk),
//! uploads are size capped and stored under collision-proof, sanitised names.

use axum::body::Body;
use axum::http::{HeaderMap, StatusCode};
use futures_util::StreamExt;
use serde::Serialize;
use serde_json::{Value, json};
use std::path::PathBuf;
use std::sync::Mutex;
use tokio::io::AsyncWriteExt;
use uuid::Uuid;

pub const MAX_FILE_BYTES: u64 = 512 * 1024 * 1024;
const MAX_INBOX_FILES: usize = 200;
const AUDIT_LOG_LIMIT: usize = 200;
const FILES_LIST_LIMIT: usize = 100;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileEntry {
    pub id: String,
    pub original_name: String,
    pub stored_name: String,
    pub size: u64,
    #[serde(rename = "type")]
    pub content_type: String,
    pub room: String,
    pub peer_id: String,
    pub peer_name: String,
    pub received_at: String,
}

#[derive(Default)]
struct Inner {
    audit: Vec<Value>,
    files: Vec<FileEntry>,
    inbox_files: usize,
}

pub struct Sidecar {
    name: String,
    started_at: String,
    inbox_dir: PathBuf,
    max_file_bytes: u64,
    max_inbox_files: usize,
    inner: Mutex<Inner>,
}

/// Strips path and control characters from an uploaded file name (same rule as `safeFileName`).
pub fn safe_file_name(name: Option<&str>) -> String {
    let cleaned: String = name
        .unwrap_or("upload.bin")
        .chars()
        .map(|c| {
            if "<>:\"/\\|?*".contains(c) || c.is_control() {
                '_'
            } else {
                c
            }
        })
        .collect();
    let collapsed = cleaned.split_whitespace().collect::<Vec<_>>().join(" ");
    let trimmed: String = collapsed.chars().take(180).collect();
    let trimmed = trimmed.trim().to_string();
    if trimmed.is_empty() {
        "upload.bin".to_string()
    } else {
        trimmed
    }
}

fn header<'a>(headers: &'a HeaderMap, name: &str) -> Option<&'a str> {
    headers.get(name).and_then(|value| value.to_str().ok())
}

impl Sidecar {
    pub fn new(name: &str, started_at: String, inbox_dir: PathBuf) -> Sidecar {
        Sidecar::with_limits(name, started_at, inbox_dir, MAX_FILE_BYTES, MAX_INBOX_FILES)
    }

    fn with_limits(
        name: &str,
        started_at: String,
        inbox_dir: PathBuf,
        max_file_bytes: u64,
        max_inbox_files: usize,
    ) -> Sidecar {
        Sidecar {
            name: name.to_string(),
            started_at,
            inbox_dir,
            max_file_bytes,
            max_inbox_files,
            inner: Mutex::new(Inner::default()),
        }
    }

    pub fn add_audit(&self, event: &str, detail: Value) {
        let mut entry = json!({
            "id": Uuid::new_v4().to_string(),
            "at": chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true),
            "event": event,
        });
        if let (Some(target), Value::Object(extra)) = (entry.as_object_mut(), detail) {
            target.extend(extra);
        }
        let mut inner = self.inner.lock().unwrap();
        inner.audit.insert(0, entry);
        inner.audit.truncate(AUDIT_LOG_LIMIT);
    }

    pub fn audit(&self) -> Vec<Value> {
        self.inner.lock().unwrap().audit.clone()
    }

    pub fn files_listing(&self) -> Value {
        json!({
            "files": self.inner.lock().unwrap().files,
            "maxFileBytes": self.max_file_bytes,
            "inboxDir": self.inbox_dir.display().to_string(),
        })
    }

    /// Public discovery payload; structurally the same as `lan-server.mjs`'s `/lan/status`.
    pub fn status_payload(&self, port: u16, scheme: &str, ips: &[(String, String)]) -> Value {
        let http = if scheme == "wss" { "https" } else { "http" };
        json!({
            "ok": true,
            "name": self.name,
            "host": "0.0.0.0",
            "port": port,
            "pairingRequired": true,
            "allowGuests": true,
            "ips": ips.iter().map(|(name, address)| json!({"name": name, "address": address})).collect::<Vec<_>>(),
            "httpUrls": ips.iter().map(|(_, address)| format!("{http}://{address}:{port}")).collect::<Vec<_>>(),
            "websocketUrls": ips.iter().map(|(_, address)| format!("{scheme}://{address}:{port}")).collect::<Vec<_>>(),
            "rooms": [],
            "audit": [],
            "files": [],
            "maxFileBytes": self.max_file_bytes,
            "startedAt": self.started_at,
        })
    }

    /// Streams an upload to the inbox. Only the full pairing code authorizes it.
    pub async fn receive_file(
        &self,
        authorized: bool,
        headers: &HeaderMap,
        body: Body,
    ) -> (StatusCode, Value) {
        let peer_id = header(headers, "x-peer-id").unwrap_or("").to_string();
        let peer_name = header(headers, "x-peer-name").unwrap_or("").to_string();
        if !authorized {
            self.add_audit(
                "file.rejected_pairing",
                json!({"peerId": peer_id, "peerName": peer_name}),
            );
            return (
                StatusCode::UNAUTHORIZED,
                json!({"ok": false, "error": "Pairing code required"}),
            );
        }
        // Atomically reserve an inbox slot before streaming so concurrent uploads cannot bypass quota.
        {
            let mut inner = self.inner.lock().unwrap();
            if inner.inbox_files >= self.max_inbox_files {
                let accepted = inner.inbox_files;
                drop(inner);
                self.add_audit(
                    "file.rejected_quota",
                    json!({"peerId": peer_id, "peerName": peer_name, "count": accepted}),
                );
                return (
                    StatusCode::INSUFFICIENT_STORAGE,
                    json!({"ok": false, "error": "Inbox file limit reached"}),
                );
            }
            inner.inbox_files += 1;
        }
        let release_slot = || {
            let mut inner = self.inner.lock().unwrap();
            inner.inbox_files = inner.inbox_files.saturating_sub(1);
        };

        let original_name = safe_file_name(header(headers, "x-file-name"));
        let stored_name = format!(
            "{}-{}-{}",
            chrono::Utc::now().timestamp_millis(),
            &Uuid::new_v4().to_string()[..8],
            original_name
        );
        let target = self.inbox_dir.join(&stored_name);
        let failure = |status: StatusCode, message: String| {
            release_slot();
            self.add_audit(
                "file.upload_failed",
                json!({"peerId": peer_id, "peerName": peer_name, "error": message}),
            );
            (status, json!({"ok": false, "error": message}))
        };
        if let Err(e) = tokio::fs::create_dir_all(&self.inbox_dir).await {
            return failure(StatusCode::INTERNAL_SERVER_ERROR, e.to_string());
        }
        let std_file = {
            let mut options = std::fs::OpenOptions::new();
            options.write(true).create_new(true);
            #[cfg(unix)]
            std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
            match options.open(&target) {
                Ok(file) => file,
                Err(e) => return failure(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()),
            }
        };
        let mut file = tokio::fs::File::from_std(std_file);
        let mut size: u64 = 0;
        let mut stream = body.into_data_stream();
        while let Some(chunk) = stream.next().await {
            let outcome = match chunk {
                Err(e) => Err((StatusCode::INTERNAL_SERVER_ERROR, e.to_string())),
                Ok(bytes) => {
                    size += bytes.len() as u64;
                    if size > self.max_file_bytes {
                        Err((StatusCode::PAYLOAD_TOO_LARGE, "File too large".to_string()))
                    } else {
                        file.write_all(&bytes)
                            .await
                            .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))
                    }
                }
            };
            if let Err((status, message)) = outcome {
                drop(file);
                let _ = tokio::fs::remove_file(&target).await;
                return failure(status, message);
            }
        }
        if let Err(e) = file.flush().await {
            drop(file);
            let _ = tokio::fs::remove_file(&target).await;
            return failure(StatusCode::INTERNAL_SERVER_ERROR, e.to_string());
        }

        let entry = FileEntry {
            id: Uuid::new_v4().to_string(),
            original_name,
            stored_name,
            size,
            content_type: header(headers, "content-type")
                .unwrap_or("application/octet-stream")
                .to_string(),
            room: header(headers, "x-room").unwrap_or("default").to_string(),
            peer_id,
            peer_name,
            received_at: chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true),
        };
        {
            let mut inner = self.inner.lock().unwrap();
            inner.files.insert(0, entry.clone());
            inner.files.truncate(FILES_LIST_LIMIT);
        }
        self.add_audit(
            "file.uploaded",
            serde_json::to_value(&entry).unwrap_or(Value::Null),
        );
        (StatusCode::OK, json!({"ok": true, "file": entry}))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_inbox() -> PathBuf {
        std::env::temp_dir().join(format!("dn-inbox-test-{}", Uuid::new_v4()))
    }

    fn headers(code: &str, name: &str) -> HeaderMap {
        let mut map = HeaderMap::new();
        map.insert("x-pairing-code", code.parse().unwrap());
        map.insert("x-file-name", name.parse().unwrap());
        map.insert("x-peer-id", "peer-1".parse().unwrap());
        map.insert("x-room", "room".parse().unwrap());
        map
    }

    #[test]
    fn file_names_lose_path_and_control_characters() {
        let long = "x".repeat(400);
        let cases = [
            Some("../etc/passwd"),
            Some("a\tb  c.csv"),
            Some("   "),
            None,
        ];
        let mut table: Vec<String> = cases
            .iter()
            .map(|name| format!("{name:?} -> {}", safe_file_name(*name)))
            .collect();
        table.push(format!(
            "400 x -> {} chars",
            safe_file_name(Some(&long)).len()
        ));
        insta::assert_snapshot!(table.join("\n"), @r#"
        Some("../etc/passwd") -> .._etc_passwd
        Some("a\tb  c.csv") -> a_b c.csv
        Some("   ") -> upload.bin
        None -> upload.bin
        400 x -> 180 chars
        "#);
    }

    #[tokio::test]
    async fn uploads_need_the_full_pairing_code_and_are_stored_owner_only() {
        let dir = temp_inbox();
        let sidecar = Sidecar::new("Data Navigator LAN", "t".into(), dir.clone());
        let (status, _) = sidecar
            .receive_file(false, &headers("770155", "a.csv"), Body::from("x"))
            .await;
        assert_eq!(
            status,
            StatusCode::UNAUTHORIZED,
            "the guest code must never write files"
        );
        assert!(!dir.exists(), "a rejected upload must not touch the disk");

        let (status, body) = sidecar
            .receive_file(true, &headers("482913", "a/b.csv"), Body::from("1,2\n"))
            .await;
        assert_eq!(status, StatusCode::OK);
        let stored = body["file"]["storedName"].as_str().unwrap().to_string();
        assert!(stored.ends_with("-a_b.csv"));
        assert_eq!(std::fs::read(dir.join(&stored)).unwrap(), b"1,2\n");
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(
                std::fs::metadata(dir.join(&stored))
                    .unwrap()
                    .permissions()
                    .mode()
                    & 0o777,
                0o600
            );
        }
        let events: Vec<String> = sidecar
            .audit()
            .iter()
            .map(|e| e["event"].as_str().unwrap().to_string())
            .collect();
        assert_eq!(events, ["file.uploaded", "file.rejected_pairing"]);
        let _ = std::fs::remove_dir_all(dir);
    }

    #[tokio::test]
    async fn oversized_uploads_and_a_full_inbox_are_refused_without_leaving_files() {
        let dir = temp_inbox();
        let sidecar = Sidecar::with_limits("n", "t".into(), dir.clone(), 4, 1);
        let (status, _) = sidecar
            .receive_file(true, &headers("c", "big.bin"), Body::from("12345"))
            .await;
        assert_eq!(status, StatusCode::PAYLOAD_TOO_LARGE);
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 0);

        let (status, _) = sidecar
            .receive_file(true, &headers("c", "ok.bin"), Body::from("1234"))
            .await;
        assert_eq!(status, StatusCode::OK);
        let (status, _) = sidecar
            .receive_file(true, &headers("c", "second.bin"), Body::from("1"))
            .await;
        assert_eq!(status, StatusCode::INSUFFICIENT_STORAGE);
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn discovery_payload_never_contains_codes_or_audit_data() {
        let sidecar = Sidecar::new("Data Navigator LAN", "t".into(), temp_inbox());
        sidecar.add_audit("peer.paired", json!({"peerName": "x"}));
        let payload =
            sidecar.status_payload(1234, "ws", &[("default".into(), "192.168.1.5".into())]);
        // nosemgrep: javascript.lang.security.detect-insecure-websocket.detect-insecure-websocket -- asserts the advertised URL of a non-TLS test hub
        assert_eq!(payload["websocketUrls"], json!(["ws://192.168.1.5:1234"]));
        assert_eq!(payload["httpUrls"], json!(["http://192.168.1.5:1234"]));
        assert_eq!(
            (payload["audit"].clone(), payload["files"].clone()),
            (json!([]), json!([]))
        );
        assert!(!payload.to_string().contains("peerName"));
    }
}
