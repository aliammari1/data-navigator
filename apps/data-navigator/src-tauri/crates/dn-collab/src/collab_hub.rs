//! LAN collaboration hub speaking the Hocuspocus 4.x wire protocol that the renderer's
//! `HocuspocusProvider` uses, with the access-code, role and read-only semantics of the pre-Tauri
//! Electron hub (`collab-pairing.ts`, `collab-auth-rate-limit.ts`, `onAuthenticate`):
//!
//! - every document key must be authenticated with a token `{code, peerId, peerName, role}` (or a
//!   bare code string) before anything else is processed or sent; frames that arrive earlier are
//!   queued and replayed after success, exactly as Hocuspocus does because the provider pipelines
//!   its first sync step behind the token;
//! - the pairing code grants the requested role (`viewer`/`reviewer` are read-only), the guest code
//!   grants read-only `viewer`/`reviewer` only, anything else is rejected with `permission-denied`;
//! - read-only connections never mutate the document (updates are answered with `SyncStatus(false)`);
//! - awareness states are stamped with the server-derived role so a peer cannot claim to be host;
//! - 40 failed authentications per minute lock out further attempts until the window expires.
//!
//! Persistence keeps the existing Tauri format: one Yjs v1 full-state snapshot per document at
//! `collab_<name>.yrs` in the databases directory, written atomically.

use crate::collab_sidecar::Sidecar;
use axum::extract::ws::{Message, WebSocket};
use futures_util::{SinkExt, StreamExt};
use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::collections::{HashMap, HashSet};
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use subtle::ConstantTimeEq;
use tokio::sync::{mpsc, watch};
use yrs::encoding::read::{Cursor, Read};
use yrs::encoding::write::Write;
use yrs::sync::awareness::{AwarenessUpdate, AwarenessUpdateEntry};
use yrs::updates::decoder::Decode;
use yrs::updates::encoder::Encode;
use yrs::{ClientID, Doc, ReadTxn, StateVector, Transact, Update};

const MSG_SYNC: u32 = 0;
const MSG_AWARENESS: u32 = 1;
const MSG_AUTH: u32 = 2;
const MSG_QUERY_AWARENESS: u32 = 3;
const MSG_CLOSE: u32 = 7;
const MSG_SYNC_STATUS: u32 = 8;
const MSG_PING: u8 = 9;
const MSG_PONG: u8 = 10;

const AUTH_TOKEN: u32 = 0;
const AUTH_PERMISSION_DENIED: u32 = 1;
const AUTH_AUTHENTICATED: u32 = 2;

const SYNC_STEP1: u32 = 0;
const SYNC_STEP2: u32 = 1;
const SYNC_UPDATE: u32 = 2;

/// Reason string the Hocuspocus server reports for any rejected authentication.
const DENIED_REASON: &str = "permission-denied";
const AUTH_WINDOW: Duration = Duration::from_secs(60);
const AUTH_MAX_FAILURES: u32 = 40;
const IDLE_TIMEOUT: Duration = Duration::from_secs(60);
const PING_INTERVAL: Duration = Duration::from_secs(15);
const MAX_PENDING_KEYS: usize = 100;
const MAX_QUEUED_MESSAGES: usize = 1000;
const MAX_QUEUED_BYTES: usize = 5 * 1024 * 1024;
const MAX_ROOMS: usize = 64;
/// DoS hardening kept from the Electron hub (`websocketOptions.maxPayload`).
pub const MAX_FRAME_BYTES: usize = 64 * 1024 * 1024;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Role {
    Host,
    Editor,
    Reviewer,
    Viewer,
}

impl Role {
    fn as_str(self) -> &'static str {
        match self {
            Role::Host => "host",
            Role::Editor => "editor",
            Role::Reviewer => "reviewer",
            Role::Viewer => "viewer",
        }
    }

    fn from_request(requested: Option<&str>) -> Role {
        match requested {
            Some("host") => Role::Host,
            Some("reviewer") => Role::Reviewer,
            Some("viewer") => Role::Viewer,
            _ => Role::Editor,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Access {
    pub role: Role,
    pub read_only: bool,
}

/// Constant-time exact comparison; an empty expected or presented code never matches.
pub fn codes_match(expected: &str, presented: &str) -> bool {
    if expected.is_empty() || presented.is_empty() || expected.len() != presented.len() {
        return false;
    }
    bool::from(expected.as_bytes().ct_eq(presented.as_bytes()))
}

/// The role is decided by WHICH code is presented, never by the client's claim alone.
pub fn derive_access(
    pairing_code: &str,
    guest_code: &str,
    presented: &str,
    requested_role: Option<&str>,
) -> Option<Access> {
    let requested = Role::from_request(requested_role);
    if codes_match(pairing_code, presented) {
        let read_only = matches!(requested, Role::Viewer | Role::Reviewer);
        return Some(Access {
            role: requested,
            read_only,
        });
    }
    if codes_match(guest_code, presented) {
        let role = if requested == Role::Reviewer {
            Role::Reviewer
        } else {
            Role::Viewer
        };
        return Some(Access {
            role,
            read_only: true,
        });
    }
    None
}

#[derive(Debug, Default, PartialEq, Eq)]
pub struct CollabToken {
    pub code: String,
    pub role: Option<String>,
    pub peer_id: Option<String>,
    pub peer_name: Option<String>,
}

#[derive(Deserialize)]
struct TokenEnvelope {
    code: String,
    role: Option<String>,
    #[serde(rename = "peerId")]
    peer_id: Option<String>,
    #[serde(rename = "peerName")]
    peer_name: Option<String>,
}

/// Parses the JSON envelope the renderer sends, or treats a bare string as the code. Never fails:
/// malformed input yields an empty or odd code that then fails authentication.
pub fn parse_token(token: &str) -> CollabToken {
    match serde_json::from_str::<TokenEnvelope>(token) {
        Ok(env) => CollabToken {
            code: env.code,
            role: env.role,
            peer_id: env.peer_id,
            peer_name: env.peer_name,
        },
        Err(_) => CollabToken {
            code: token.to_string(),
            role: None,
            peer_id: None,
            peer_name: None,
        },
    }
}

#[derive(Default)]
struct FailureWindow {
    started: Option<Instant>,
    count: u32,
}

impl FailureWindow {
    fn roll(&mut self) {
        if self.started.is_none_or(|s| s.elapsed() > AUTH_WINDOW) {
            self.started = Some(Instant::now());
            self.count = 0;
        }
    }
}

struct Peer {
    key: String,
    tx: mpsc::UnboundedSender<Message>,
}

struct Room {
    doc: Mutex<Doc>,
    snapshot_path: PathBuf,
    awareness: Mutex<HashMap<ClientID, (u32, Arc<str>)>>,
    peers: Mutex<HashMap<u64, Peer>>,
}

fn frame(key: &str, ty: u32, body: impl FnOnce(&mut Vec<u8>)) -> Vec<u8> {
    let mut out = Vec::new();
    out.write_string(key);
    out.write_var(ty);
    body(&mut out);
    out
}

fn send(tx: &mpsc::UnboundedSender<Message>, bytes: Vec<u8>) {
    let _ = tx.send(Message::Binary(bytes.into()));
}

impl Room {
    fn load(snapshot_path: PathBuf) -> Room {
        let doc = Doc::new();
        if let Ok(bytes) = std::fs::read(&snapshot_path) {
            if let Ok(update) = Update::decode_v1(&bytes) {
                let _ = doc.transact_mut().apply_update(update);
            }
        }
        Room {
            doc: Mutex::new(doc),
            snapshot_path,
            awareness: Mutex::new(HashMap::new()),
            peers: Mutex::new(HashMap::new()),
        }
    }

    fn state_vector_bytes(&self) -> Vec<u8> {
        let doc = self.doc.lock().unwrap();
        let sv = doc.transact().state_vector();
        sv.encode_v1()
    }

    fn diff_since(&self, sv: &StateVector) -> Vec<u8> {
        let doc = self.doc.lock().unwrap();
        let txn = doc.transact();
        txn.encode_state_as_update_v1(sv)
    }

    /// Applies a remote update and persists the full state atomically.
    fn apply_and_persist(&self, update: &[u8]) -> bool {
        let Ok(update) = Update::decode_v1(update) else {
            return false;
        };
        let full = {
            let doc = self.doc.lock().unwrap();
            let mut txn = doc.transact_mut();
            if txn.apply_update(update).is_err() {
                return false;
            }
            txn.encode_state_as_update_v1(&StateVector::default())
        };
        let tmp = self.snapshot_path.with_extension("yrs.tmp");
        if std::fs::write(&tmp, &full)
            .and_then(|()| std::fs::rename(&tmp, &self.snapshot_path))
            .is_err()
        {
            eprintln!(
                "collab hub: failed to persist {}",
                self.snapshot_path.display()
            );
        }
        true
    }

    /// True when applying `update` to a scratch copy would not change the state vector, mirroring
    /// Yjs `snapshotContainsUpdate` for the read-only sync-step-2 acknowledgement.
    fn already_contains(&self, update: &[u8]) -> bool {
        let Ok(update) = Update::decode_v1(update) else {
            return false;
        };
        let full = self.diff_since(&StateVector::default());
        let scratch = Doc::new();
        if let Ok(base) = Update::decode_v1(&full) {
            let _ = scratch.transact_mut().apply_update(base);
        }
        let before = scratch.transact().state_vector();
        let _ = scratch.transact_mut().apply_update(update);
        let after = scratch.transact().state_vector();
        after == before
    }

    fn broadcast(&self, except: Option<u64>, make: impl Fn(&str) -> Vec<u8>) {
        let peers = self.peers.lock().unwrap();
        for (id, peer) in peers.iter() {
            if Some(*id) != except {
                send(&peer.tx, make(&peer.key));
            }
        }
    }

    fn awareness_frame(key: &str, entries: &HashMap<ClientID, AwarenessUpdateEntry>) -> Vec<u8> {
        let update = AwarenessUpdate {
            clients: entries.clone(),
        };
        frame(key, MSG_AWARENESS, |out| out.write_buf(update.encode_v1()))
    }

    fn live_awareness(&self) -> HashMap<ClientID, AwarenessUpdateEntry> {
        self.awareness
            .lock()
            .unwrap()
            .iter()
            .filter(|(_, (_, json))| json.as_ref() != "null")
            .map(|(id, (clock, json))| {
                (
                    *id,
                    AwarenessUpdateEntry {
                        clock: *clock,
                        json: json.clone(),
                    },
                )
            })
            .collect()
    }

    /// Merges awareness entries (newer clock wins) and returns the ones that changed.
    fn merge_awareness(
        &self,
        entries: HashMap<ClientID, AwarenessUpdateEntry>,
    ) -> HashMap<ClientID, AwarenessUpdateEntry> {
        let mut map = self.awareness.lock().unwrap();
        let mut changed = HashMap::new();
        for (id, entry) in entries {
            let newer = match map.get(&id) {
                None => true,
                Some((clock, json)) => {
                    entry.clock > *clock
                        || (entry.clock == *clock
                            && entry.json.as_ref() == "null"
                            && json.as_ref() != "null")
                }
            };
            if newer {
                map.insert(id, (entry.clock, entry.json.clone()));
                changed.insert(id, entry);
            }
        }
        changed
    }

    fn remove_peer(&self, conn_id: u64, controlled: &HashSet<ClientID>) {
        self.peers.lock().unwrap().remove(&conn_id);
        let removals: HashMap<ClientID, AwarenessUpdateEntry> = {
            let map = self.awareness.lock().unwrap();
            controlled
                .iter()
                .filter_map(|id| {
                    map.get(id).map(|(clock, _)| {
                        (
                            *id,
                            AwarenessUpdateEntry {
                                clock: clock + 1,
                                json: "null".into(),
                            },
                        )
                    })
                })
                .collect()
        };
        if removals.is_empty() {
            return;
        }
        let changed = self.merge_awareness(removals);
        if !changed.is_empty() {
            self.broadcast(None, |key| Room::awareness_frame(key, &changed));
        }
    }
}

struct Authed {
    room: Arc<Room>,
    conn_id: u64,
    access: Access,
    controlled: HashSet<ClientID>,
    /// Guest session identity when authenticated with a session credential.
    session_sub: Option<String>,
    peer_id: Option<String>,
    peer_name: Option<String>,
}

enum KeyState {
    Pending { queue: Vec<Vec<u8>>, bytes: usize },
    Ready(Authed),
}

pub struct HubConfig {
    pub data_dir: PathBuf,
    pub inbox_dir: PathBuf,
    pub pairing_code: String,
    pub guest_code: String,
    pub started_at: String,
    /// Host secret and room that guest session credentials are signed with and bound to.
    pub host_secret: String,
    pub room: String,
}

pub struct Hub {
    pairing_code: String,
    guest_code: String,
    host_secret: String,
    room: String,
    data_dir: PathBuf,
    pub sidecar: Sidecar,
    rooms: Mutex<HashMap<String, Arc<Room>>>,
    failures: Mutex<FailureWindow>,
    http_failures: Mutex<HashMap<std::net::IpAddr, FailureWindow>>,
    shutdown: watch::Sender<bool>,
    next_conn: AtomicU64,
    /// Guest session identities (`sub`) revoked by the host; checked on every authorization and
    /// on every frame of an open connection.
    revoked: Mutex<HashSet<String>>,
    revoke_signal: watch::Sender<u64>,
}

/// File-safe name for a document; names that need rewriting get a hash suffix so distinct names
/// never share a snapshot. The room the hub was started with keeps the legacy `collab_<room>.yrs`.
fn snapshot_file_name(document: &str) -> String {
    let safe: String = document
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                c
            } else {
                '_'
            }
        })
        .collect();
    if safe == document && !safe.is_empty() {
        return format!("collab_{safe}.yrs");
    }
    let digest = Sha256::digest(document.as_bytes());
    format!("collab_{safe}-{}.yrs", hex::encode(&digest[..4]))
}

impl Hub {
    pub fn new(config: HubConfig) -> Arc<Hub> {
        let (shutdown, _) = watch::channel(false);
        Arc::new(Hub {
            pairing_code: config.pairing_code,
            guest_code: config.guest_code,
            host_secret: config.host_secret,
            room: config.room,
            data_dir: config.data_dir,
            sidecar: Sidecar::new("Data Navigator LAN", config.started_at, config.inbox_dir),
            rooms: Mutex::new(HashMap::new()),
            failures: Mutex::new(FailureWindow::default()),
            http_failures: Mutex::new(HashMap::new()),
            shutdown,
            next_conn: AtomicU64::new(1),
            revoked: Mutex::new(HashSet::new()),
            revoke_signal: watch::channel(0).0,
        })
    }

    /// Access for a guest session credential. Role and permissions come from the signed token,
    /// never from what the client claims; only an `editor` session may write, and guest sessions
    /// are strictly scoped to the hub's configured `self.room`.
    fn session_access(&self, presented: &str, document: &str) -> Option<Access> {
        if document != self.room {
            return None;
        }
        let session = self.verified_session(presented)?;
        let role = Role::from_request(Some(&session.role));
        Some(Access {
            role,
            read_only: role != Role::Editor,
        })
    }

    /// Per-IP rate limit check for HTTP pairing-code endpoints (`/lan/audit`, `/lan/files`).
    pub fn check_http_rate_limit(&self, ip: std::net::IpAddr) -> bool {
        let mut map = self.http_failures.lock().unwrap();
        if let Some(window) = map.get_mut(&ip) {
            window.roll();
            return window.count < 15;
        }
        true
    }

    /// Record a failed HTTP pairing-code attempt for `ip`.
    pub fn record_http_failure(&self, ip: std::net::IpAddr) {
        let mut map = self.http_failures.lock().unwrap();
        if map.len() >= 1024 && !map.contains_key(&ip) {
            map.retain(|_, w| w.started.is_some_and(|s| s.elapsed() < AUTH_WINDOW));
        }
        let window = map.entry(ip).or_default();
        window.roll();
        window.count += 1;
    }

    /// Whether `presented` may upload to the inbox: the pairing code, or a guest session whose
    /// approved permissions include `uploadData`. The guest code and other sessions may not.
    /// A guest session that verifies and has not been revoked.
    pub fn verified_session(&self, presented: &str) -> Option<crate::collab_guest::GuestSession> {
        let session =
            crate::collab_guest::verify_session(presented, &self.host_secret, &self.room)?;
        (!self.is_revoked(&session.sub)).then_some(session)
    }

    pub fn is_revoked(&self, sub: &str) -> bool {
        self.revoked.lock().unwrap().contains(sub)
    }

    /// Revokes a guest session for good: later authorizations fail and every open connection
    /// authenticated with it is closed.
    pub fn revoke_guest(&self, sub: &str) {
        self.revoked.lock().unwrap().insert(sub.to_string());
        self.revoke_signal
            .send_modify(|generation| *generation += 1);
    }

    pub fn upload_allowed(&self, presented: &str) -> bool {
        codes_match(&self.pairing_code, presented)
            || self
                .verified_session(presented)
                .is_some_and(|s| s.permissions.iter().any(|p| p == "uploadData"))
    }

    pub fn pairing_code(&self) -> &str {
        &self.pairing_code
    }

    fn peer_left(&self, key: &str, done: &Authed) {
        done.room.remove_peer(done.conn_id, &done.controlled);
        self.sidecar.add_audit(
            "peer.left",
            serde_json::json!({
                "room": key.split('\0').next().unwrap_or(key), "peerId": done.peer_id,
                "peerName": done.peer_name, "role": done.access.role.as_str()
            }),
        );
    }

    /// Closes every socket served by this hub.
    pub fn shutdown(&self) {
        let _ = self.shutdown.send(true);
    }

    #[cfg(test)]
    fn authorize(&self, token: &str) -> Option<Access> {
        self.authorize_token_for_document(&parse_token(token), &self.room)
    }

    #[cfg(test)]
    fn authorize_token(&self, parsed: &CollabToken) -> Option<Access> {
        self.authorize_token_for_document(parsed, &self.room)
    }

    fn authorize_token_for_document(&self, parsed: &CollabToken, document: &str) -> Option<Access> {
        {
            let mut window = self.failures.lock().unwrap();
            window.roll();
            if window.count >= AUTH_MAX_FAILURES {
                return None;
            }
        }
        let access = self.session_access(&parsed.code, document).or_else(|| {
            derive_access(
                &self.pairing_code,
                &self.guest_code,
                &parsed.code,
                parsed.role.as_deref(),
            )
        });
        if access.is_none() {
            let mut window = self.failures.lock().unwrap();
            window.roll();
            window.count += 1;
        }
        access
    }

    fn room(&self, document: &str) -> Option<Arc<Room>> {
        let mut rooms = self.rooms.lock().unwrap();
        if let Some(room) = rooms.get(document) {
            return Some(room.clone());
        }
        if rooms.len() >= MAX_ROOMS {
            return None;
        }
        let room = Arc::new(Room::load(self.data_dir.join(snapshot_file_name(document))));
        rooms.insert(document.to_string(), room.clone());
        Some(room)
    }

    /// Serves one upgraded websocket until it closes, idles out, or the hub shuts down.
    pub async fn serve_socket(self: Arc<Self>, socket: WebSocket) {
        let (mut sink, mut stream) = socket.split();
        let (tx, mut rx) = mpsc::unbounded_channel::<Message>();
        let writer = tokio::spawn(async move {
            while let Some(message) = rx.recv().await {
                if sink.send(message).await.is_err() {
                    break;
                }
            }
            let _ = sink.close().await;
        });
        let mut shutdown = self.shutdown.subscribe();
        let mut revocations = self.revoke_signal.subscribe();
        let mut ping =
            tokio::time::interval_at(tokio::time::Instant::now() + PING_INTERVAL, PING_INTERVAL);
        let mut last_received = Instant::now();
        let mut session = Session {
            hub: self.clone(),
            tx: tx.clone(),
            keys: HashMap::new(),
        };
        loop {
            tokio::select! {
                _ = shutdown.changed() => break,
                _ = revocations.changed() => {
                    if session.has_revoked_guest() {
                        break;
                    }
                }
                _ = ping.tick() => {
                    if last_received.elapsed() > IDLE_TIMEOUT {
                        break;
                    }
                    send(&tx, vec![MSG_PING]);
                }
                incoming = stream.next() => match incoming {
                    Some(Ok(Message::Binary(data))) => {
                        last_received = Instant::now();
                        if !session.handle(&data) {
                            break;
                        }
                    }
                    Some(Ok(Message::Close(_)) | Err(_)) | None => break,
                    Some(Ok(_)) => last_received = Instant::now(),
                }
            }
        }
        session.cleanup();
        drop(session);
        drop(tx);
        let _ = writer.await;
    }
}

struct Session {
    hub: Arc<Hub>,
    tx: mpsc::UnboundedSender<Message>,
    keys: HashMap<String, KeyState>,
}

impl Session {
    fn has_revoked_guest(&self) -> bool {
        self.keys.values().any(|state| {
            matches!(state, KeyState::Ready(done)
                if done.session_sub.as_deref().is_some_and(|sub| self.hub.is_revoked(sub)))
        })
    }

    /// Returns false when the socket must be closed.
    fn handle(&mut self, data: &[u8]) -> bool {
        if self.has_revoked_guest() {
            return false;
        }
        if data.len() == 1 && (data[0] == MSG_PONG || data[0] == MSG_PING) {
            return true;
        }
        let mut cursor = Cursor::new(data);
        let Ok(key) = cursor.read_string().map(str::to_owned) else {
            return false;
        };
        if matches!(self.keys.get(&key), Some(KeyState::Ready(_))) {
            return self.dispatch(&key, cursor);
        }
        let Ok(ty) = cursor.read_var::<u32>() else {
            return false;
        };
        if ty == MSG_AUTH && cursor.read_var::<u32>().ok() == Some(AUTH_TOKEN) {
            let token = cursor.read_string().unwrap_or("").to_owned();
            return self.authenticate(&key, &token);
        }
        if !self.keys.contains_key(&key) {
            let pending = self
                .keys
                .values()
                .filter(|k| matches!(k, KeyState::Pending { .. }))
                .count();
            if pending >= MAX_PENDING_KEYS {
                return false;
            }
            self.keys.insert(
                key.clone(),
                KeyState::Pending {
                    queue: Vec::new(),
                    bytes: 0,
                },
            );
        }
        let total_messages: usize = self
            .keys
            .values()
            .map(|k| {
                if let KeyState::Pending { queue, .. } = k {
                    queue.len()
                } else {
                    0
                }
            })
            .sum();
        let total_bytes: usize = self
            .keys
            .values()
            .map(|k| {
                if let KeyState::Pending { bytes, .. } = k {
                    *bytes
                } else {
                    0
                }
            })
            .sum();
        if total_messages + 1 > MAX_QUEUED_MESSAGES || total_bytes + data.len() > MAX_QUEUED_BYTES {
            return false;
        }
        if let Some(KeyState::Pending { queue, bytes }) = self.keys.get_mut(&key) {
            queue.push(data.to_vec());
            *bytes += data.len();
        }
        true
    }

    fn authenticate(&mut self, key: &str, token: &str) -> bool {
        let document = key.split('\0').next().unwrap_or(key).to_string();
        let parsed = parse_token(token);
        let access = self.hub.authorize_token_for_document(&parsed, &document);
        let room = access.and_then(|_| self.hub.room(&document));
        let (Some(access), Some(room)) = (access, room) else {
            self.hub.sidecar.add_audit(
                "pairing.rejected",
                serde_json::json!({"room": document, "peerId": parsed.peer_id, "peerName": parsed.peer_name}),
            );
            self.keys.remove(key);
            send(
                &self.tx,
                frame(key, MSG_AUTH, |out| {
                    out.write_var(AUTH_PERMISSION_DENIED);
                    out.write_string(DENIED_REASON);
                }),
            );
            return true;
        };
        let queued = match self.keys.remove(key) {
            Some(KeyState::Pending { queue, .. }) => queue,
            _ => Vec::new(),
        };
        let conn_id = self.hub.next_conn.fetch_add(1, Ordering::Relaxed);
        send(
            &self.tx,
            frame(key, MSG_AUTH, |out| {
                out.write_var(AUTH_AUTHENTICATED);
                out.write_string(if access.read_only {
                    "readonly"
                } else {
                    "read-write"
                });
            }),
        );
        room.peers.lock().unwrap().insert(
            conn_id,
            Peer {
                key: key.to_string(),
                tx: self.tx.clone(),
            },
        );
        let live = room.live_awareness();
        if !live.is_empty() {
            send(&self.tx, Room::awareness_frame(key, &live));
        }
        self.hub.sidecar.add_audit(
            "peer.paired",
            serde_json::json!({
                "room": document, "peerId": parsed.peer_id,
                "peerName": parsed.peer_name, "role": access.role.as_str()
            }),
        );
        self.keys.insert(
            key.to_string(),
            KeyState::Ready(Authed {
                room,
                conn_id,
                access,
                controlled: HashSet::new(),
                session_sub: self.hub.verified_session(&parsed.code).map(|s| s.sub),
                peer_id: parsed.peer_id,
                peer_name: parsed.peer_name,
            }),
        );
        for message in queued {
            let mut cursor = Cursor::new(&message);
            let _ = cursor.read_string();
            if !self.dispatch(key, cursor) {
                return false;
            }
        }
        true
    }

    fn dispatch(&mut self, key: &str, mut cursor: Cursor<'_>) -> bool {
        let Some(KeyState::Ready(authed)) = self.keys.get_mut(key) else {
            return true;
        };
        let Ok(ty) = cursor.read_var::<u32>() else {
            return true;
        };
        match ty {
            MSG_SYNC => {
                let Ok(sub) = cursor.read_var::<u32>() else {
                    return true;
                };
                let Ok(payload) = cursor.read_buf() else {
                    return true;
                };
                match sub {
                    SYNC_STEP1 => {
                        let Ok(sv) = StateVector::decode_v1(payload) else {
                            return true;
                        };
                        let own = authed.room.state_vector_bytes();
                        send(
                            &self.tx,
                            frame(key, MSG_SYNC, |out| {
                                out.write_var(SYNC_STEP1);
                                out.write_buf(&own);
                            }),
                        );
                        let diff = authed.room.diff_since(&sv);
                        send(
                            &self.tx,
                            frame(key, MSG_SYNC, |out| {
                                out.write_var(SYNC_STEP2);
                                out.write_buf(&diff);
                            }),
                        );
                    }
                    SYNC_STEP2 | SYNC_UPDATE => {
                        let applied = if authed.access.read_only {
                            sub == SYNC_STEP2 && authed.room.already_contains(payload)
                        } else if authed.room.apply_and_persist(payload) {
                            let update = payload.to_vec();
                            authed.room.broadcast(Some(authed.conn_id), |peer_key| {
                                frame(peer_key, MSG_SYNC, |out| {
                                    out.write_var(SYNC_UPDATE);
                                    out.write_buf(&update);
                                })
                            });
                            true
                        } else {
                            false
                        };
                        send(
                            &self.tx,
                            frame(key, MSG_SYNC_STATUS, |out| {
                                out.write_var(u32::from(applied));
                            }),
                        );
                    }
                    _ => {}
                }
            }
            MSG_AWARENESS => {
                let Ok(payload) = cursor.read_buf() else {
                    return true;
                };
                let Ok(update) = AwarenessUpdate::decode_v1(payload) else {
                    return true;
                };
                let mut entries = update.clients;
                for entry in entries.values_mut() {
                    entry.json = stamp_role(&entry.json, authed.access.role);
                }
                authed.controlled.extend(entries.keys().copied());
                let changed = authed.room.merge_awareness(entries);
                if !changed.is_empty() {
                    authed.room.broadcast(Some(authed.conn_id), |peer_key| {
                        Room::awareness_frame(peer_key, &changed)
                    });
                }
            }
            MSG_QUERY_AWARENESS => {
                let live = authed.room.live_awareness();
                if !live.is_empty() {
                    send(&self.tx, Room::awareness_frame(key, &live));
                }
            }
            MSG_CLOSE => {
                if let Some(KeyState::Ready(done)) = self.keys.remove(key) {
                    self.hub.peer_left(key, &done);
                }
                return !self.keys.is_empty();
            }
            _ => {}
        }
        true
    }

    fn cleanup(&mut self) {
        for (key, state) in self.keys.drain() {
            if let KeyState::Ready(done) = state {
                self.hub.peer_left(&key, &done);
            }
        }
    }
}

/// Awareness is client-asserted; overwrite `user.role` with the server-derived role.
fn stamp_role(json: &Arc<str>, role: Role) -> Arc<str> {
    let Ok(mut value) = serde_json::from_str::<serde_json::Value>(json) else {
        return json.clone();
    };
    if let Some(user) = value.get_mut("user").and_then(|u| u.as_object_mut()) {
        user.insert(
            "role".into(),
            serde_json::Value::String(role.as_str().into()),
        );
        if let Ok(text) = serde_json::to_string(&value) {
            return text.into();
        }
    }
    json.clone()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_hub() -> Arc<Hub> {
        Hub::new(HubConfig {
            data_dir: std::env::temp_dir(),
            inbox_dir: std::env::temp_dir().join("dn-hub-test-inbox"),
            pairing_code: "482913".into(),
            guest_code: "770155".into(),
            started_at: "t".into(),
            host_secret: "s".repeat(32),
            room: "r".into(),
        })
    }

    #[test]
    fn pairing_code_grants_requested_role_and_read_only_for_viewer_and_reviewer() {
        let grant = |role| derive_access("482913", "770155", "482913", role);
        assert_eq!(
            grant(Some("host")),
            Some(Access {
                role: Role::Host,
                read_only: false
            })
        );
        assert_eq!(
            grant(Some("bogus")),
            Some(Access {
                role: Role::Editor,
                read_only: false
            })
        );
        assert_eq!(
            grant(Some("viewer")),
            Some(Access {
                role: Role::Viewer,
                read_only: true
            })
        );
        assert_eq!(
            grant(Some("reviewer")),
            Some(Access {
                role: Role::Reviewer,
                read_only: true
            })
        );
    }

    #[test]
    fn guest_code_never_grants_write_access_whatever_role_is_claimed() {
        let grant = |role| derive_access("482913", "770155", "770155", role);
        assert_eq!(
            grant(Some("host")),
            Some(Access {
                role: Role::Viewer,
                read_only: true
            })
        );
        assert_eq!(
            grant(Some("editor")),
            Some(Access {
                role: Role::Viewer,
                read_only: true
            })
        );
        assert_eq!(
            grant(Some("reviewer")),
            Some(Access {
                role: Role::Reviewer,
                read_only: true
            })
        );
    }

    #[test]
    fn missing_wrong_empty_or_case_changed_codes_are_rejected() {
        for presented in ["", "000000", "48291", "4829133", " 482913"] {
            assert_eq!(
                derive_access("482913", "770155", presented, None),
                None,
                "{presented:?}"
            );
        }
        assert_eq!(derive_access("", "", "", None), None);
        assert_eq!(derive_access("ABC123", "", "abc123", None), None);
    }

    #[test]
    fn token_is_a_json_envelope_or_a_bare_code_and_never_fails_to_parse() {
        let envelope =
            parse_token(r#"{"code":"482913","peerId":"p","peerName":"n","role":"viewer"}"#);
        assert_eq!(
            envelope,
            CollabToken {
                code: "482913".into(),
                role: Some("viewer".into()),
                peer_id: Some("p".into()),
                peer_name: Some("n".into())
            }
        );
        assert_eq!(parse_token("482913").code, "482913");
        assert_eq!(parse_token("").code, "");
        assert_eq!(parse_token(r#"{"nope":1}"#).code, r#"{"nope":1}"#);
    }

    fn session(
        role: &str,
        permissions: &[&str],
        room: &str,
        exp_offset_ms: i64,
        secret: &str,
    ) -> String {
        use crate::collab_guest::{now_ms, sign_jwt};
        sign_jwt(
            "dn-session",
            "guest-session",
            serde_json::json!({"sub": "guest-1", "room": room, "role": role, "name": "G", "permissions": permissions}),
            now_ms() + exp_offset_ms,
            now_ms(),
            secret,
        )
    }

    fn envelope(code: &str, role: &str) -> CollabToken {
        parse_token(&format!(r#"{{"code":"{code}","role":"{role}"}}"#))
    }

    #[test]
    fn guest_session_credentials_decide_access_and_client_claims_cannot_elevate_them() {
        let hub = test_hub();
        let secret = "s".repeat(32);
        let access = |token: &str, claimed: &str| hub.authorize_token(&envelope(token, claimed));
        let reviewer = session("reviewer", &["viewReports"], "r", 60_000, &secret);
        let viewer = session("viewer", &["viewReports"], "r", 60_000, &secret);
        let editor = session(
            "editor",
            &["viewReports", "editComments"],
            "r",
            60_000,
            &secret,
        );
        let granted = [
            access(&editor, "editor").map(|a| (a.role, a.read_only)),
            // Claiming editor or host with a viewer/reviewer credential stays read-only.
            access(&viewer, "editor").map(|a| (a.role, a.read_only)),
            access(&reviewer, "host").map(|a| (a.role, a.read_only)),
            // Claiming viewer with an editor credential does not demote the signed role.
            access(&editor, "viewer").map(|a| (a.role, a.read_only)),
        ];
        assert_eq!(
            granted,
            [
                Some((Role::Editor, false)),
                Some((Role::Viewer, true)),
                Some((Role::Reviewer, true)),
                Some((Role::Editor, false)),
            ]
        );
    }

    #[test]
    fn forged_expired_foreign_room_or_malformed_session_credentials_are_rejected() {
        let hub = test_hub();
        let secret = "s".repeat(32);
        let good = session("editor", &["viewReports"], "r", 60_000, &secret);
        // Tamper with the signed payload: swap in a payload that claims a different role.
        let (head, rest) = good.split_once('.').unwrap();
        let (_, sig) = rest.split_once('.').unwrap();
        let forged_payload = session("editor", &["viewReports"], "r", 60_000, &"x".repeat(32));
        let forged_body = forged_payload.split('.').nth(1).unwrap();
        let rejected = [
            session("editor", &["viewReports"], "r", 60_000, "wrong-secret"),
            session("editor", &["viewReports"], "r", -1_000, &secret),
            session("editor", &["viewReports"], "other-room", 60_000, &secret),
            session("owner", &["viewReports"], "r", 60_000, &secret),
            session("editor", &["exportData"], "r", 60_000, &secret),
            session("editor", &["viewReports", "root"], "r", 60_000, &secret),
            format!("{head}.{forged_body}.{sig}"),
            format!("{good}x"),
            "not.a.token".to_string(),
        ];
        let outcomes: Vec<bool> = rejected
            .iter()
            .map(|token| hub.authorize_token(&envelope(token, "editor")).is_some())
            .collect();
        assert_eq!(outcomes, vec![false; rejected.len()]);
    }

    #[test]
    fn inbox_upload_needs_the_pairing_code_or_an_approved_upload_permission() {
        let hub = test_hub();
        let secret = "s".repeat(32);
        let with_upload = session(
            "reviewer",
            &["viewReports", "uploadData"],
            "r",
            60_000,
            &secret,
        );
        let without = session(
            "editor",
            &["viewReports", "editComments"],
            "r",
            60_000,
            &secret,
        );
        let allowed = [
            hub.upload_allowed("482913"),
            hub.upload_allowed(&with_upload),
            hub.upload_allowed(&without),
            hub.upload_allowed("770155"),
            hub.upload_allowed(""),
        ];
        assert_eq!(allowed, [true, true, false, false, false]);
    }

    #[test]
    fn revoking_a_guest_session_blocks_it_everywhere_but_leaves_other_sessions_alone() {
        use crate::collab_guest::{now_ms, sign_jwt};
        let hub = test_hub();
        let secret = "s".repeat(32);
        let token = |sub: &str| {
            sign_jwt(
                "dn-session",
                "guest-session",
                serde_json::json!({"sub": sub, "room": "r", "role": "editor", "permissions": ["viewReports", "uploadData"]}),
                now_ms() + 60_000,
                now_ms(),
                &secret,
            )
        };
        let (a, b) = (token("guest-a"), token("guest-b"));
        let before = (
            hub.authorize_token(&envelope(&a, "editor")).is_some(),
            hub.upload_allowed(&a),
        );
        hub.revoke_guest("guest-a");
        let after = (
            hub.authorize_token(&envelope(&a, "editor")).is_some(),
            hub.upload_allowed(&a),
            hub.authorize_token(&envelope(&b, "editor")).is_some(),
            hub.upload_allowed(&b),
        );
        assert_eq!((before, after), ((true, true), (false, false, true, true)));
    }

    #[test]
    fn session_without_a_guest_identity_or_with_an_expired_lifetime_never_verifies() {
        use crate::collab_guest::{now_ms, sign_jwt};
        let hub = test_hub();
        let secret = "s".repeat(32);
        let make = |sub: &str, exp: i64| {
            sign_jwt(
                "dn-session",
                "guest-session",
                serde_json::json!({"sub": sub, "room": "r", "role": "editor", "permissions": ["viewReports"]}),
                exp,
                now_ms(),
                &secret,
            )
        };
        let outcomes = [
            hub.authorize_token(&envelope(&make("host", now_ms() + 60_000), "editor"))
                .is_some(),
            hub.authorize_token(&envelope(&make("guest-x", now_ms() - 1), "editor"))
                .is_some(),
            hub.authorize_token(&envelope(&make("guest-x", now_ms() + 60_000), "editor"))
                .is_some(),
        ];
        assert_eq!(outcomes, [false, false, true]);
    }

    #[test]
    fn snapshot_names_keep_the_legacy_format_and_never_collide() {
        assert_eq!(
            snapshot_file_name("telecom-default"),
            "collab_telecom-default.yrs"
        );
        assert_ne!(snapshot_file_name("a.b"), snapshot_file_name("a_b"));
        assert_ne!(snapshot_file_name("../x"), snapshot_file_name("__x"));
    }

    #[test]
    fn awareness_role_is_stamped_from_the_server_side_role() {
        let spoofed: Arc<str> = r#"{"user":{"name":"mallory","role":"host"}}"#.into();
        let stamped = stamp_role(&spoofed, Role::Viewer);
        let value: serde_json::Value = serde_json::from_str(&stamped).unwrap();
        assert_eq!(value["user"]["role"], "viewer");
        assert_eq!(value["user"]["name"], "mallory");
        assert_eq!(stamp_role(&"null".into(), Role::Viewer).as_ref(), "null");
    }

    #[test]
    fn failed_attempts_lock_out_further_authentication_for_the_window() {
        let hub = test_hub();
        for _ in 0..AUTH_MAX_FAILURES {
            assert!(hub.authorize("wrong").is_none());
        }
        assert!(hub.authorize(r#"{"code":"482913"}"#).is_none());
        hub.failures.lock().unwrap().started = Some(
            Instant::now()
                .checked_sub(AUTH_WINDOW + Duration::from_secs(1))
                .unwrap(),
        );
        assert!(hub.authorize(r#"{"code":"482913"}"#).is_some());
    }
}
