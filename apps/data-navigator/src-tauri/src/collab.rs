use ts_rs::TS;
use crate::collab_hub::{Hub, HubConfig, MAX_FRAME_BYTES, codes_match};
use crate::collab_tls::{ensure_material, insecure_transport_allowed, tls_directory, ws_scheme};
use crate::state::{AppState, CollabHandle, random_hex};
use axum::Router;
use axum::body::Body;
use axum::extract::State as AxumState;
use axum::extract::ws::{WebSocketUpgrade, rejection::WebSocketUpgradeRejection};
use axum::http::{HeaderMap, HeaderValue, StatusCode, header};
use axum::response::{Html, IntoResponse, Json};
use axum::routing::get;
use axum_server::tls_rustls::RustlsConfig;
use mdns_sd::{ServiceDaemon, ServiceEvent, ServiceInfo};
use rand::Rng;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::net::{IpAddr, SocketAddr, UdpSocket};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tauri::State;
use tokio::sync::watch;

const MDNS_SERVICE_TYPE: &str = "_data-navigator._tcp.local.";

/// Contract of the renderer's `ElectronCollabStatus` (see `adapters/lan/lan-collab.ts`).
#[derive(Debug, Serialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct CollabStatus {
    pub running: bool,
    pub port: Option<u16>,
    pub pairing_code: Option<String>,
    pub guest_code: Option<String>,
    pub room: Option<String>,
    pub advertising: bool,
    pub discovering: bool,
    pub websocket_urls: Vec<String>,
    /// Plain `ws://127.0.0.1:<port>` for this app's own renderer connection.
    pub loopback_url: Option<String>,
    pub ips: Vec<LanAddress>,
    pub db_path: Option<String>,
    pub started_at: Option<String>,
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
pub struct LanAddress {
    pub name: String,
    pub address: String,
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
pub struct CollabStopped {
    pub stopped: bool,
}

#[derive(Debug, Deserialize, TS)]

#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase")]
pub struct CollabStartInput {
    pub port: Option<u16>,
    pub room: Option<String>,
    pub pairing_code: Option<String>,
    pub guest_code: Option<String>,
    pub advertise: Option<bool>,
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct DiscoveredPeer {
    pub instance_name: String,
    pub host: String,
    pub port: u16,
    pub addresses: Vec<String>,
    pub room: Option<String>,
}

/// Shared state for the hub's HTTP routes; the websocket protocol lives in [`Hub`].
struct HubHttpState {
    assets: Option<Arc<dyn crate::collab_guest_ui::AssetSource>>,
    hub: Arc<Hub>,
    port: u16,
    guests: Arc<crate::collab_guest::GuestJoin>,
}

async fn ws_handler(
    ws: WebSocketUpgrade,
    AxumState(state): AxumState<Arc<HubHttpState>>,
) -> impl IntoResponse {
    let hub = state.hub.clone();
    ws.max_message_size(MAX_FRAME_BYTES)
        .on_upgrade(move |socket| hub.serve_socket(socket))
}

// nosemgrep: javascript.lang.security.detect-insecure-websocket.detect-insecure-websocket -- documentation only, no connection is made here
/// The renderer connects to the bare `ws://host:port` URL (as it did to Hocuspocus), so the root
/// path upgrades to the hub protocol and plain GETs keep serving the join page.
async fn root_handler(
    ws: Result<WebSocketUpgrade, WebSocketUpgradeRejection>,
    state: AxumState<Arc<HubHttpState>>,
) -> axum::response::Response {
    match ws {
        Ok(ws) => ws_handler(ws, state).await.into_response(),
        Err(_) => {
            Html("<!doctype html><title>Data Navigator</title><p>Data Navigator LAN hub.</p>")
                .into_response()
        }
    }
}

fn start_mdns_advertiser(room: &str, port: u16) -> Option<ServiceDaemon> {
    let mdns = ServiceDaemon::new().ok()?;
    let host_label = format!("dn-{}", random_hex(3));
    let host_name = format!("{host_label}.local.");
    let mut props = HashMap::new();
    props.insert("room".to_string(), room.to_string());
    props.insert("version".to_string(), env!("CARGO_PKG_VERSION").to_string());
    let info = ServiceInfo::new(
        MDNS_SERVICE_TYPE,
        &format!("DataNavigator-{room}"),
        &host_name,
        "",
        port,
        props,
    )
    .ok()?
    .enable_addr_auto();
    mdns.register(info).ok()?;
    Some(mdns)
}

/// JSON response with the sidecar's headers; the renderer is cross-origin isolated (COEP), so
/// every sidecar answer carries `Cross-Origin-Resource-Policy: cross-origin`, and the code-gated
/// file routes also allow cross-origin callers.
fn sidecar_json(
    status: StatusCode,
    body: serde_json::Value,
    cors: bool,
) -> axum::response::Response {
    let mut response = (status, Json(body)).into_response();
    let headers = response.headers_mut();
    headers.insert(
        "cross-origin-resource-policy",
        HeaderValue::from_static("cross-origin"),
    );
    if cors {
        headers.insert(
            header::ACCESS_CONTROL_ALLOW_ORIGIN,
            HeaderValue::from_static("*"),
        );
    }
    response
}

fn presented_pairing_code(headers: &HeaderMap) -> &str {
    headers
        .get("x-pairing-code")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
}

fn pairing_required() -> axum::response::Response {
    sidecar_json(
        StatusCode::UNAUTHORIZED,
        serde_json::json!({"ok": false, "error": "Pairing code required"}),
        false,
    )
}

async fn lan_status_handler(
    AxumState(state): AxumState<Arc<HubHttpState>>,
) -> axum::response::Response {
    let ips: Vec<(String, String)> = lan_addresses()
        .into_iter()
        .map(|ip| (ip.name, ip.address))
        .collect();
    sidecar_json(
        StatusCode::OK,
        state
            .hub
            .sidecar
            .status_payload(state.port, ws_scheme(), &ips),
        false,
    )
}

async fn lan_audit_handler(
    AxumState(state): AxumState<Arc<HubHttpState>>,
    axum::extract::ConnectInfo(peer): axum::extract::ConnectInfo<SocketAddr>,
    headers: HeaderMap,
) -> axum::response::Response {
    if !state.hub.check_http_rate_limit(peer.ip()) {
        return sidecar_json(
            StatusCode::TOO_MANY_REQUESTS,
            serde_json::json!({"ok": false, "error": "Too many failed pairing attempts"}),
            false,
        );
    }
    if !codes_match(state.hub.pairing_code(), presented_pairing_code(&headers)) {
        state.hub.record_http_failure(peer.ip());
        return pairing_required();
    }
    sidecar_json(
        StatusCode::OK,
        serde_json::json!({"audit": state.hub.sidecar.audit()}),
        false,
    )
}

async fn lan_files_list_handler(
    AxumState(state): AxumState<Arc<HubHttpState>>,
    axum::extract::ConnectInfo(peer): axum::extract::ConnectInfo<SocketAddr>,
    headers: HeaderMap,
) -> axum::response::Response {
    if !state.hub.check_http_rate_limit(peer.ip()) {
        return sidecar_json(
            StatusCode::TOO_MANY_REQUESTS,
            serde_json::json!({"ok": false, "error": "Too many failed pairing attempts"}),
            false,
        );
    }
    if !codes_match(state.hub.pairing_code(), presented_pairing_code(&headers)) {
        state.hub.record_http_failure(peer.ip());
        return pairing_required();
    }
    sidecar_json(StatusCode::OK, state.hub.sidecar.files_listing(), false)
}

async fn lan_files_upload_handler(
    AxumState(state): AxumState<Arc<HubHttpState>>,
    axum::extract::ConnectInfo(peer): axum::extract::ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    body: Body,
) -> axum::response::Response {
    if !state.hub.check_http_rate_limit(peer.ip()) {
        return sidecar_json(
            StatusCode::TOO_MANY_REQUESTS,
            serde_json::json!({"ok": false, "error": "Too many failed pairing attempts"}),
            true,
        );
    }
    let allowed = state.hub.upload_allowed(presented_pairing_code(&headers));
    if !allowed {
        state.hub.record_http_failure(peer.ip());
    }
    let (status, payload) = state
        .hub
        .sidecar
        .receive_file(allowed, &headers, body)
        .await;
    sidecar_json(status, payload, true)
}

async fn lan_files_preflight_handler() -> axum::response::Response {
    let mut response = StatusCode::NO_CONTENT.into_response();
    let headers = response.headers_mut();
    headers.insert(
        header::ACCESS_CONTROL_ALLOW_ORIGIN,
        HeaderValue::from_static("*"),
    );
    headers.insert(
        header::ACCESS_CONTROL_ALLOW_METHODS,
        HeaderValue::from_static("GET,POST,OPTIONS"),
    );
    headers.insert(
        header::ACCESS_CONTROL_ALLOW_HEADERS,
        HeaderValue::from_static(
            "content-type,x-file-name,x-peer-id,x-peer-name,x-room,x-pairing-code",
        ),
    );
    headers.insert(
        "cross-origin-resource-policy",
        HeaderValue::from_static("cross-origin"),
    );
    response
}

/// Who a guest browser is: verified from the session cookie, never from anything the page claims.
async fn guest_session_handler(
    AxumState(state): AxumState<Arc<HubHttpState>>,
    headers: HeaderMap,
) -> axum::response::Response {
    let session = crate::collab_guest_ui::session_cookie(&headers)
        .and_then(|token| state.hub.verified_session(&token));
    match session {
        Some(session) => sidecar_json(
            StatusCode::OK,
            serde_json::json!({
                "isGuest": true, "sub": session.sub, "role": session.role,
                "permissions": session.permissions,
            }),
            false,
        ),
        None => sidecar_json(
            StatusCode::UNAUTHORIZED,
            serde_json::json!({"error": "no session"}),
            false,
        ),
    }
}

/// Serves only the allow-listed browser-guest resources from the embedded renderer.
async fn guest_asset_handler(
    AxumState(state): AxumState<Arc<HubHttpState>>,
    uri: axum::http::Uri,
    headers: HeaderMap,
) -> axum::response::Response {
    use crate::collab_guest_ui::{Class, classify, session_cookie};
    let path = uri.path();
    let class = classify(path);
    let not_found = || StatusCode::NOT_FOUND.into_response();
    if class == Class::Denied {
        return not_found();
    }
    if class == Class::Session
        && session_cookie(&headers)
            .and_then(|token| state.hub.verified_session(&token))
            .is_none()
    {
        return StatusCode::UNAUTHORIZED.into_response();
    }
    let asset = state.assets.as_ref().and_then(|assets| assets.get(path));
    let (bytes, mime) = match asset {
        Some(found) => found,
        None if path == "/guest/waiting" => {
            return crate::collab_guest::waiting_fallback().into_response();
        }
        None => return not_found(),
    };
    let mut response = (StatusCode::OK, bytes).into_response();
    let out = response.headers_mut();
    if let Ok(value) = HeaderValue::from_str(&mime) {
        out.insert(header::CONTENT_TYPE, value);
    }
    out.insert(
        header::X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    // Invite links carry a token in the query string; never leak it through Referer.
    out.insert(
        header::REFERRER_POLICY,
        HeaderValue::from_static("no-referrer"),
    );
    out.insert(
        "cross-origin-resource-policy",
        HeaderValue::from_static("same-origin"),
    );
    out.insert(
        header::CACHE_CONTROL,
        HeaderValue::from_static(if path.starts_with("/_next/static/") {
            "public, max-age=31536000, immutable"
        } else {
            "no-store"
        }),
    );
    response
}

/// Debug-only HTTP twin of the `collab_guest_revoke` IPC command, for the live probe.
#[cfg(any(test, debug_assertions))]
fn debug_moderation_router(state: Arc<HubHttpState>) -> Router {
    use axum::routing::post;
    async fn revoke(
        AxumState(state): AxumState<Arc<HubHttpState>>,
        headers: HeaderMap,
        Json(body): Json<serde_json::Value>,
    ) -> StatusCode {
        if !state.guests.is_moderator(&headers) {
            return StatusCode::UNAUTHORIZED;
        }
        match body["sub"].as_str() {
            Some(sub) => {
                state.hub.revoke_guest(sub);
                state.guests.forget_session(sub);
                StatusCode::OK
            }
            None => StatusCode::BAD_REQUEST,
        }
    }
    Router::new()
        .route("/api/guest/revoke", post(revoke))
        .with_state(state)
}

#[cfg(not(any(test, debug_assertions)))]
fn debug_moderation_router(_: Arc<HubHttpState>) -> Router {
    Router::new()
}

fn hub_router(hub_state: Arc<HubHttpState>) -> Router {
    Router::new()
        .route("/api/guest/session", get(guest_session_handler))
        .fallback(get(guest_asset_handler))
        .route("/", get(root_handler))
        .route("/ws", get(ws_handler))
        .route("/health", get(|| async { "ok" }))
        .route("/lan/status", get(lan_status_handler))
        .route("/lan/discover", get(lan_status_handler))
        .route("/lan/audit", get(lan_audit_handler))
        .route(
            "/lan/files",
            get(lan_files_list_handler)
                .post(lan_files_upload_handler)
                .options(lan_files_preflight_handler),
        )
        .with_state(hub_state.clone())
        .merge(debug_moderation_router(hub_state.clone()))
        .merge(crate::collab_guest::guest_router(hub_state.guests.clone()))
}

/// Primary outbound IPv4 address (no packet is sent; the OS only picks the route).
fn lan_addresses() -> Vec<LanAddress> {
    let primary = UdpSocket::bind("0.0.0.0:0")
        .and_then(|socket| {
            socket.connect("192.0.2.1:9")?;
            socket.local_addr()
        })
        .ok()
        .map(|addr| addr.ip())
        .filter(|ip| matches!(ip, IpAddr::V4(v4) if !v4.is_loopback() && !v4.is_unspecified()));
    primary
        .map(|ip| {
            vec![LanAddress {
                name: "default".into(),
                address: ip.to_string(),
            }]
        })
        .unwrap_or_default()
}

fn status_of(handle: &CollabHandle) -> CollabStatus {
    if !handle.running {
        return CollabStatus {
            running: false,
            port: None,
            pairing_code: None,
            guest_code: None,
            room: None,
            advertising: false,
            discovering: false,
            websocket_urls: Vec::new(),
            loopback_url: None,
            ips: Vec::new(),
            db_path: None,
            started_at: None,
        };
    }
    let ips = lan_addresses();
    CollabStatus {
        running: true,
        port: Some(handle.port),
        pairing_code: Some(handle.pairing_code.clone()),
        guest_code: Some(handle.guest_code.clone()),
        room: Some(handle.room.clone()),
        advertising: handle.advertising,
        discovering: false,
        websocket_urls: ips
            .iter()
            .map(|ip| format!("{}://{}:{}", ws_scheme(), ip.address, handle.port))
            .collect(),
        loopback_url: (handle.loopback_port != 0)
            .then(|| format!("ws://127.0.0.1:{}", handle.loopback_port)),
        ips,
        db_path: Some(handle.snapshot_path.clone()),
        started_at: Some(handle.started_at.clone()),
    }
}

/// Cryptographically random 6-digit code, as the Electron hub generated (100000-999999).
fn generate_access_code() -> String {
    rand::thread_rng().gen_range(100_000..1_000_000).to_string()
}

fn non_empty(value: Option<String>) -> Option<String> {
    value
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
}

/// How many consecutive ports are tried when the requested one is busy (same as the Electron hub).
const PORT_SCAN_LIMIT: u16 = 24;

async fn bind_with_port_scan(requested: u16) -> Result<tokio::net::TcpListener, String> {
    let mut last_error = String::new();
    for offset in 0..=PORT_SCAN_LIMIT {
        let Some(port) = requested.checked_add(offset) else {
            break;
        };
        match tokio::net::TcpListener::bind(SocketAddr::from(([0, 0, 0, 0], port))).await {
            Ok(listener) => return Ok(listener),
            Err(e) if e.kind() == std::io::ErrorKind::AddrInUse => last_error = e.to_string(),
            Err(e) => {
                return Err(format!(
                    "Failed to bind LAN collab server on port {port}: {e}"
                ));
            }
        }
    }
    Err(format!(
        "Failed to bind LAN collab server near port {requested}: {last_error}"
    ))
}

/// The app's embedded renderer, as the browser-guest asset source.
struct TauriAssets(tauri::AppHandle);

impl crate::collab_guest_ui::AssetSource for TauriAssets {
    fn get(&self, path: &str) -> Option<(Vec<u8>, String)> {
        let resolver = self.0.asset_resolver();
        resolver
            .get(path.to_string())
            .or_else(|| {
                if matches!(path, "/guest/waiting" | "/dashboard/collaborative") {
                    resolver.get("index.html".to_string())
                } else {
                    None
                }
            })
            .map(|asset| (asset.bytes, asset.mime_type))
    }
}

/// Certificate material for the hub's current addresses, or `None` only for the debug-build
/// developer hatch; any failure to obtain material is an error, never a cleartext fallback.
async fn tls_config(
    data_dir: &std::path::Path,
    ca_keys: &dyn crate::auth_crypto::KeyStore,
) -> Result<Option<RustlsConfig>, String> {
    if insecure_transport_allowed() {
        return Ok(None);
    }
    let hosts: Vec<String> = lan_addresses().into_iter().map(|ip| ip.address).collect();
    let material = ensure_material(&tls_directory(data_dir), &hosts, ca_keys)?;
    RustlsConfig::from_pem(material.cert_pem.clone(), material.key_pem.clone())
        .await
        .map(Some)
        .map_err(|e| format!("LAN TLS certificate is unusable: {e}"))
}

/// Serves the hub over HTTPS/WSS (or plain HTTP only when `tls` is `None`, a debug-only hatch).
async fn serve_hub(
    listener: tokio::net::TcpListener,
    app: Router,
    tls: Option<RustlsConfig>,
    shutdown: impl std::future::Future<Output = ()> + Send + 'static,
) {
    let make = app.into_make_service_with_connect_info::<SocketAddr>();
    match tls {
        Some(config) => {
            let Ok(std_listener) = listener.into_std() else {
                return;
            };
            let handle = axum_server::Handle::new();
            let stopper = handle.clone();
            tokio::spawn(async move {
                shutdown.await;
                stopper.graceful_shutdown(Some(Duration::from_secs(2)));
            });
            if let Ok(server) = axum_server::from_tcp_rustls(std_listener, config) {
                let _ = server.handle(handle).serve(make).await;
            }
        }
        None => {
            let _ = axum::serve(listener, make)
                .with_graceful_shutdown(shutdown)
                .await;
        }
    }
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct TlsStatus {
    pub directory: String,
    pub has_cert: bool,
    pub has_key: bool,
    pub has_root_ca: bool,
    pub ready: bool,
    pub mkcert_on_path: bool,
    pub insecure_transport_allowed: bool,
}

fn tls_status_of(data_dir: &std::path::Path) -> TlsStatus {
    let dir = tls_directory(data_dir);
    let has = |name: &str| dir.join(name).is_file();
    let has_cert = has("cert.pem");
    let has_root_ca = has("rootCA.pem");
    // Generated leaf keys are ephemeral and memory-only (generated.json + rootCA.pem);
    // operator/mkcert material provides key.pem on disk.
    let has_key = has("key.pem") || (has("generated.json") && has_root_ca);
    TlsStatus {
        directory: dir.display().to_string(),
        has_cert,
        has_key,
        has_root_ca,
        ready: has_cert && has_key && has_root_ca,
        mkcert_on_path: false,
        insecure_transport_allowed: insecure_transport_allowed(),
    }
}

#[tauri::command]
pub fn collab_tls_status(state: State<'_, AppState>) -> Result<TlsStatus, String> {
    state.ensure_unlocked()?;
    Ok(tls_status_of(&state.data_dir))
}

/// Generates the local CA and host certificate. Never changes the operating system trust store;
/// guests and this host's webview install `rootCA.pem` themselves (see `collab_export_guest_trust`).
#[tauri::command]
pub fn collab_provision_tls(state: State<'_, AppState>) -> Result<TlsStatus, String> {
    state.ensure_unlocked()?;
    let hosts: Vec<String> = lan_addresses().into_iter().map(|ip| ip.address).collect();
    ensure_material(
        &tls_directory(&state.data_dir),
        &hosts,
        state.ca_keys.as_ref(),
    )?;
    Ok(tls_status_of(&state.data_dir))
}

/// Path of the root CA certificate that browser guests install to trust this host.
#[tauri::command]
pub fn collab_export_guest_trust(state: State<'_, AppState>) -> Result<String, String> {
    state.ensure_unlocked()?;
    let hosts: Vec<String> = lan_addresses().into_iter().map(|ip| ip.address).collect();
    let material = ensure_material(
        &tls_directory(&state.data_dir),
        &hosts,
        state.ca_keys.as_ref(),
    )?;
    Ok(material.root_ca_path.display().to_string())
}

#[tauri::command]
pub async fn collab_start(
    app: tauri::AppHandle,
    input: Option<CollabStartInput>,
    state: State<'_, AppState>,
) -> Result<CollabStatus, String> {
    state.ensure_unlocked()?;
    state.ensure_online()?;

    // Idempotent like the Electron hub: a running hub keeps its codes and room.
    {
        let guard = state
            .collab
            .lock()
            .map_err(|_| "Collab lock poisoned".to_string())?;
        if guard.running {
            return Ok(status_of(&guard));
        }
    }

    let input = input.unwrap_or(CollabStartInput {
        port: None,
        room: None,
        pairing_code: None,
        guest_code: None,
        advertise: None,
    });
    let room = non_empty(input.room).unwrap_or_else(|| "telecom-default".to_string());
    let pairing_code = non_empty(input.pairing_code).unwrap_or_else(generate_access_code);
    let guest_code = non_empty(input.guest_code).unwrap_or_else(generate_access_code);

    // TLS is required: a hub that cannot get certificate material does not start (no downgrade).
    let tls = tls_config(&state.data_dir, state.ca_keys.as_ref()).await?;
    let listener = bind_with_port_scan(input.port.unwrap_or(1234)).await?;
    let actual_port = listener.local_addr().map_err(|e| e.to_string())?.port();
    // This app's own renderer connects over a loopback-only plain listener: that traffic
    // never leaves the machine, and the webview cannot trust the local CA without installing
    // it in the OS store. Guests keep using the TLS listener above.
    let loopback_listener = tokio::net::TcpListener::bind(("127.0.0.1", 0))
        .await
        .map_err(|e| format!("Cannot bind loopback hub listener: {e}"))?;
    let loopback_port = loopback_listener
        .local_addr()
        .map_err(|e| e.to_string())?
        .port();

    let started_at = chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true);
    let assets: Option<Arc<dyn crate::collab_guest_ui::AssetSource>> =
        Some(Arc::new(TauriAssets(app)));
    let hub = Hub::new(HubConfig {
        data_dir: state.databases_dir.clone(),
        inbox_dir: state.data_dir.join("lan-inbox"),
        pairing_code: pairing_code.clone(),
        guest_code: guest_code.clone(),
        started_at: started_at.clone(),
        host_secret: state.host_secret.clone(),
        room: room.clone(),
    });
    let guests = crate::collab_guest::GuestJoin::new(
        state.host_secret.clone(),
        room.clone(),
        pairing_code.clone(),
    );
    let app = hub_router(Arc::new(HubHttpState {
        assets,
        hub: hub.clone(),
        port: actual_port,
        guests: guests.clone(),
    }));

    let mdns_daemon = if input.advertise == Some(false) {
        None
    } else {
        start_mdns_advertiser(&room, actual_port)
    };
    let advertising = mdns_daemon.is_some();
    let (shutdown_tx, shutdown_rx) = watch::channel(false);
    let mut hub_shutdown = shutdown_rx.clone();
    let loopback_app = app.clone();
    tokio::spawn(async move {
        serve_hub(listener, app, tls, async move {
            let _ = hub_shutdown.changed().await;
        })
        .await;
        if let Some(mdns) = mdns_daemon {
            let _ = mdns.shutdown();
        }
    });
    let mut loopback_shutdown = shutdown_rx;
    tokio::spawn(async move {
        let _ = axum::serve(loopback_listener, loopback_app)
            .with_graceful_shutdown(async move {
                let _ = loopback_shutdown.changed().await;
            })
            .await;
    });

    let mut guard = state
        .collab
        .lock()
        .map_err(|_| "Collab lock poisoned".to_string())?;
    guard.running = true;
    guard.port = actual_port;
    guard.loopback_port = loopback_port;
    guard.room = room;
    guard.pairing_code = pairing_code;
    guard.guest_code = guest_code;
    guard.started_at = started_at;
    guard.advertising = advertising;
    guard.snapshot_path = state.databases_dir.display().to_string();
    guard.hub = Some(hub);
    guard.guests = Some(guests);
    guard.shutdown_tx = Some(shutdown_tx);
    Ok(status_of(&guard))
}

fn running_guests(
    state: &AppState,
) -> Result<(Arc<Hub>, Arc<crate::collab_guest::GuestJoin>), String> {
    let guard = state
        .collab
        .lock()
        .map_err(|_| "Collab lock poisoned".to_string())?;
    match (&guard.hub, &guard.guests) {
        (Some(hub), Some(guests)) => Ok((hub.clone(), guests.clone())),
        _ => Err("The LAN hub is not running.".to_string()),
    }
}

/// Host-only (IPC, never HTTP): guests waiting for approval.
#[tauri::command]
pub fn collab_guest_pending(state: State<'_, AppState>) -> Result<Vec<serde_json::Value>, String> {
    state.ensure_unlocked()?;
    Ok(running_guests(&state)?.1.pending_list())
}

#[derive(Debug, Deserialize, TS)]

#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase")]
pub struct GuestDecisionInput {
    pub id: String,
    pub decision: String,
    pub role: Option<String>,
    pub permissions: Option<Vec<serde_json::Value>>,
}

/// Host-only (IPC, never HTTP): approve with a role and permissions, or deny.
#[tauri::command]
pub fn collab_guest_resolve(
    input: GuestDecisionInput,
    state: State<'_, AppState>,
) -> Result<serde_json::Value, String> {
    state.ensure_unlocked()?;
    let (_, guests) = running_guests(&state)?;
    match input.decision.as_str() {
        "approve" => guests
            .approve(
                &input.id,
                input.role.as_deref().unwrap_or(""),
                &input.permissions.unwrap_or_default(),
            )
            .map_err(|(status, why)| format!("{} {why}", status.as_u16())),
        "deny" => guests
            .deny(&input.id)
            .map(|()| serde_json::json!({"ok": true}))
            .map_err(|(status, why)| format!("{} {why}", status.as_u16())),
        _ => Err("400 invalid decision".to_string()),
    }
}

/// Host-only: approved guest sessions still within their lifetime.
#[tauri::command]
pub fn collab_guest_sessions(state: State<'_, AppState>) -> Result<Vec<serde_json::Value>, String> {
    state.ensure_unlocked()?;
    Ok(running_guests(&state)?.1.active_sessions())
}

/// Host-only: revokes one guest session now. Its open connections close and it cannot reconnect.
#[tauri::command]
pub fn collab_guest_revoke(sub: String, state: State<'_, AppState>) -> Result<(), String> {
    state.ensure_unlocked()?;
    let (hub, guests) = running_guests(&state)?;
    hub.revoke_guest(&sub);
    guests.forget_session(&sub);
    Ok(())
}

#[tauri::command]
pub fn collab_stop(state: State<'_, AppState>) -> Result<CollabStopped, String> {
    state.ensure_unlocked()?;
    let mut guard = state
        .collab
        .lock()
        .map_err(|_| "Collab lock poisoned".to_string())?;
    if let Some(hub) = guard.hub.take() {
        hub.shutdown();
    }
    if let Some(tx) = guard.shutdown_tx.take() {
        let _ = tx.send(true);
    }
    *guard = CollabHandle::default();
    Ok(CollabStopped { stopped: true })
}

#[tauri::command]
pub fn collab_status(state: State<'_, AppState>) -> Result<CollabStatus, String> {
    state.ensure_unlocked()?;
    let guard = state
        .collab
        .lock()
        .map_err(|_| "Collab lock poisoned".to_string())?;
    Ok(status_of(&guard))
}

#[tauri::command]
pub fn collab_get_host_secret(state: State<'_, AppState>) -> Result<String, String> {
    state.ensure_unlocked()?;
    Ok(state.host_secret.clone())
}

/// Pure-Rust mDNS discovery of active Data Navigator LAN collaboration rooms (Online mode only).
#[tauri::command]
pub async fn collab_discover_peers(
    timeout_ms: Option<u64>,
    state: State<'_, AppState>,
) -> Result<Vec<DiscoveredPeer>, String> {
    state.ensure_unlocked()?;
    state.ensure_online()?;

    let dur = Duration::from_millis(timeout_ms.unwrap_or(1500).clamp(300, 5000));
    tokio::task::spawn_blocking(move || {
        let mdns = ServiceDaemon::new().map_err(|e| format!("mDNS init failed: {e}"))?;
        let receiver = mdns
            .browse(MDNS_SERVICE_TYPE)
            .map_err(|e| format!("mDNS browse failed: {e}"))?;
        let deadline = Instant::now() + dur;
        let mut peers: HashMap<String, DiscoveredPeer> = HashMap::new();

        while Instant::now() < deadline {
            let remaining = deadline.saturating_duration_since(Instant::now());
            match receiver.recv_timeout(remaining.min(Duration::from_millis(200))) {
                Ok(ServiceEvent::ServiceResolved(info)) => {
                    let addresses: Vec<String> = info
                        .get_addresses()
                        .iter()
                        .map(std::string::ToString::to_string)
                        .collect();
                    let room = info
                        .get_properties()
                        .get("room")
                        .map(|p| p.val_str().to_string());
                    let key = info.get_fullname().to_string();
                    peers.insert(
                        key,
                        DiscoveredPeer {
                            instance_name: info.get_fullname().to_string(),
                            host: info.get_hostname().to_string(),
                            port: info.get_port(),
                            addresses,
                            room,
                        },
                    );
                }
                Ok(_) => {}
                Err(_) => break,
            }
        }
        let _ = mdns.shutdown();
        Ok(peers.into_values().collect())
    })
    .await
    .map_err(|e| format!("mDNS discovery task failed: {e}"))?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn generated_access_codes_are_six_digits() {
        for _ in 0..50 {
            let code = generate_access_code();
            assert!(
                code.len() == 6 && code.chars().all(|c| c.is_ascii_digit()),
                "{code}"
            );
        }
    }

    #[test]
    fn status_of_a_stopped_hub_exposes_no_codes_or_addresses() {
        let status = serde_json::to_value(status_of(&CollabHandle::default())).unwrap();
        assert_eq!(
            status,
            serde_json::json!({
                "running": false, "port": null, "pairingCode": null, "guestCode": null,
                "room": null, "advertising": false, "discovering": false, "websocketUrls": [],
                "loopbackUrl": null,
                "ips": [], "dbPath": null, "startedAt": null
            })
        );
    }

    #[test]
    fn status_of_a_running_hub_matches_the_renderer_contract() {
        let handle = CollabHandle {
            running: true,
            port: 1234,
            loopback_port: 4321,
            room: "telecom-default".into(),
            pairing_code: "482913".into(),
            guest_code: "770155".into(),
            started_at: "2026-12-06T00:00:00.000Z".into(),
            advertising: true,
            snapshot_path: "/data/databases".into(),
            ..CollabHandle::default()
        };
        let status = serde_json::to_value(status_of(&handle)).unwrap();
        let mut keys: Vec<&str> = status
            .as_object()
            .unwrap()
            .keys()
            .map(String::as_str)
            .collect();
        keys.sort_unstable();
        assert_eq!(
            keys,
            [
                "advertising",
                "dbPath",
                "discovering",
                "guestCode",
                "ips",
                "loopbackUrl",
                "pairingCode",
                "port",
                "room",
                "running",
                "startedAt",
                "websocketUrls"
            ]
        );
        assert_eq!(
            (status["port"].clone(), status["guestCode"].clone()),
            (1234.into(), "770155".into())
        );
        assert_eq!(
            status["loopbackUrl"],
            serde_json::json!("ws://127.0.0.1:4321")
        );
    }

    /// Probe harness (ignored): serves the real hub on loopback until `$DN_PROBE_DIR/stop` exists.
    /// Driven by `tests/native/collab-hub/run.mjs`, which connects the renderer's real provider.
    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "manual probe server driven by DN_PROBE_* environment variables"]
    async fn serve_hub_for_probe() {
        // Every path "exists" in this fake bundle, so the probe can show the allow-list, not the
        // bundle's contents, decides what a guest can fetch.
        struct EverythingExists;
        impl crate::collab_guest_ui::AssetSource for EverythingExists {
            fn get(&self, path: &str) -> Option<(Vec<u8>, String)> {
                Some((format!("embedded:{path}").into_bytes(), "text/plain".into()))
            }
        }
        let dir = std::path::PathBuf::from(std::env::var("DN_PROBE_DIR").expect("DN_PROBE_DIR"));
        let port: u16 = std::env::var("DN_PROBE_PORT").unwrap().parse().unwrap();
        let hub = Hub::new(HubConfig {
            data_dir: dir.clone(),
            inbox_dir: dir.join("inbox"),
            pairing_code: std::env::var("DN_PROBE_CODE").unwrap(),
            guest_code: std::env::var("DN_PROBE_GUEST").unwrap(),
            started_at: "probe".into(),
            host_secret: "s".repeat(32),
            room: "probe".into(),
        });
        let state = Arc::new(HubHttpState {
            assets: Some(Arc::new(EverythingExists)),
            hub: hub.clone(),
            port,
            guests: crate::collab_guest::GuestJoin::new(
                "s".repeat(32),
                "probe".into(),
                std::env::var("DN_PROBE_CODE").unwrap(),
            ),
        });
        let listener = tokio::net::TcpListener::bind(("127.0.0.1", port))
            .await
            .unwrap();
        let app = hub_router(state);
        let tls = if insecure_transport_allowed() {
            None
        } else {
            let material = ensure_material(
                &dir.join("tls"),
                &["127.0.0.1".to_string()],
                &crate::auth_crypto::MemoryKeyStore::new(),
            )
            .unwrap();
            Some(
                RustlsConfig::from_pem(material.cert_pem.clone(), material.key_pem.clone())
                    .await
                    .unwrap(),
            )
        };
        tokio::spawn(async move {
            serve_hub(listener, app, tls, std::future::pending()).await;
        });
        while !dir.join("stop").exists() {
            tokio::time::sleep(Duration::from_millis(100)).await;
        }
        hub.shutdown();
    }
}
