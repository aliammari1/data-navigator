//! Host-approved guest invitations for the LAN hub.
//!
//! Ports the Electron-era Next.js flow without new policy: an HS256 invite token (1 h, single use)
//! signed with the host secret, a pairing-code check, a pending request (5 min, merged per
//! room/name/device, 100 max), host approval or denial with a granted role and permissions, a
//! session token that lives until the next local midnight, and an `accept` step that hands the
//! approved guest the hub URL. Tokens use the same JWT-style wire format as
//! `packages/collaboration/src/model/lan.ts`, so the renderer's existing `signInviteToken` output
//! verifies here unchanged.

use crate::collab_hub::codes_match;
use axum::extract::{ConnectInfo, Query, State};
use axum::http::{HeaderMap, HeaderValue, StatusCode, header};
use axum::response::{Html, IntoResponse, Redirect, Response};
use axum::routing::{get, post};
use axum::{Form, Json, Router};
use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use hmac::{Hmac, Mac};
use serde::Deserialize;
use serde_json::{Value, json};
use sha2::Sha256;
use std::net::SocketAddr;
use std::sync::{Arc, Mutex};

const PENDING_TTL_MS: i64 = 5 * 60 * 1000;
const RESOLVED_TTL_MS: i64 = 30_000;
const MAX_PENDING: usize = 100;
const MAX_CONSUMED_INVITES: usize = 1024;
const GUEST_COOKIE: &str = "dn_guest_session";
const GUEST_PERMISSIONS: [&str; 7] = [
    "viewReports",
    "uploadData",
    "exportData",
    "editComments",
    "useAI",
    "manageUsers",
    "accessSettings",
];
const ROLES: [&str; 3] = ["viewer", "editor", "reviewer"];

type HmacSha256 = Hmac<Sha256>;

pub(crate) fn sign_jwt(
    typ: &str,
    aud: &str,
    payload: Value,
    exp_ms: i64,
    now_ms: i64,
    secret: &str,
) -> String {
    let mut body = json!({
        "iss": "data-navigator", "aud": aud, "jti": uuid::Uuid::new_v4().to_string(),
        "iat": now_ms, "exp": exp_ms,
    });
    if let (Some(target), Some(extra)) = (body.as_object_mut(), payload.as_object()) {
        for (key, value) in extra {
            target.insert(key.clone(), value.clone());
        }
    }
    let header = json!({"alg": "HS256", "typ": typ});
    let input = format!(
        "{}.{}",
        URL_SAFE_NO_PAD.encode(header.to_string()),
        URL_SAFE_NO_PAD.encode(body.to_string())
    );
    let mut mac = HmacSha256::new_from_slice(secret.as_bytes()).expect("hmac accepts any key size");
    mac.update(input.as_bytes());
    format!(
        "{input}.{}",
        URL_SAFE_NO_PAD.encode(mac.finalize().into_bytes())
    )
}

fn verify_jwt(token: &str, typ: &str, aud: &str, now_ms: i64, secret: &str) -> Option<Value> {
    let mut parts = token.split('.');
    let (header_b64, payload_b64, sig_b64) = (parts.next()?, parts.next()?, parts.next()?);
    if parts.next().is_some() {
        return None;
    }
    let mut mac = HmacSha256::new_from_slice(secret.as_bytes()).ok()?;
    mac.update(format!("{header_b64}.{payload_b64}").as_bytes());
    mac.verify_slice(&URL_SAFE_NO_PAD.decode(sig_b64).ok()?)
        .ok()?;
    let header: Value = serde_json::from_slice(&URL_SAFE_NO_PAD.decode(header_b64).ok()?).ok()?;
    if header["typ"] != typ || header["alg"] != "HS256" {
        return None;
    }
    let payload: Value = serde_json::from_slice(&URL_SAFE_NO_PAD.decode(payload_b64).ok()?).ok()?;
    if payload["iss"] != "data-navigator" || payload["aud"] != aud {
        return None;
    }
    let exp = payload["exp"].as_f64()?;
    if exp < now_ms as f64 {
        return None;
    }
    Some(payload)
}

/// What a verified guest session token entitles its bearer to.
pub struct GuestSession {
    /// Stable identity of the approved guest; the handle used to revoke the session.
    pub sub: String,
    pub role: String,
    pub permissions: Vec<String>,
}

/// Verifies a guest session credential for `room`: signature, type, audience, a mandatory expiry,
/// the room binding, a known role and only permissions from the closed set (with `viewReports`).
/// The result, not any client claim, decides what the bearer may do.
pub fn verify_session(token: &str, secret: &str, room: &str) -> Option<GuestSession> {
    let payload = verify_jwt(token, "dn-session", "guest-session", now_ms(), secret)?;
    payload["exp"].as_f64()?;
    if payload["room"] != room {
        return None;
    }
    let sub = payload["sub"]
        .as_str()
        .filter(|s| s.starts_with("guest-"))?
        .to_string();
    let role = payload["role"]
        .as_str()
        .filter(|r| ROLES.contains(r))?
        .to_string();
    let permissions: Vec<String> = payload["permissions"]
        .as_array()?
        .iter()
        .map(|p| {
            p.as_str()
                .filter(|p| GUEST_PERMISSIONS.contains(p))
                .map(String::from)
        })
        .collect::<Option<_>>()?;
    permissions
        .iter()
        .any(|p| p == "viewReports")
        .then_some(GuestSession {
            sub,
            role,
            permissions,
        })
}

/// Epoch milliseconds of the next 00:00 in the host's local timezone (sessions never outlive the day).
fn next_local_midnight_ms(now_ms: i64) -> i64 {
    use chrono::{Duration, Local, TimeZone};
    let now = Local
        .timestamp_millis_opt(now_ms)
        .single()
        .unwrap_or_else(Local::now);
    let tomorrow = now.date_naive() + Duration::days(1);
    tomorrow
        .and_hms_opt(0, 0, 0)
        .and_then(|midnight| Local.from_local_datetime(&midnight).earliest())
        .map_or(now_ms + 24 * 3600 * 1000, |dt| dt.timestamp_millis())
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Status {
    Pending,
    Approved,
    Denied,
}

struct Pending {
    id: String,
    name: String,
    role: String,
    client_ip: Option<String>,
    requested_at: i64,
    expires_at: i64,
    status: Status,
    approved_role: Option<String>,
    session_token: Option<String>,
}

struct ActiveSession {
    sub: String,
    name: String,
    role: String,
    expires_at: i64,
}

#[derive(Default)]
struct Store {
    pending: Vec<Pending>,
    sessions: Vec<ActiveSession>,
    consumed: Vec<String>,
    /// Per-IP pairing-code failure counter: `(window_start_ms, count)`.
    code_failures: std::collections::HashMap<std::net::IpAddr, (i64, u32)>,
}

impl Store {
    fn prune(&mut self, now: i64) {
        self.pending.retain(|guest| guest.expires_at > now);
    }
}

/// Invite, approval and session state for one running hub.
pub struct GuestJoin {
    host_secret: String,
    room: String,
    /// The hub's pairing code: guests must type it, but invite tokens never carry it.
    pairing_code: String,
    store: Mutex<Store>,
}

impl GuestJoin {
    pub fn new(host_secret: String, room: String, pairing_code: String) -> Arc<Self> {
        Arc::new(Self {
            host_secret,
            room,
            pairing_code,
            store: Mutex::new(Store::default()),
        })
    }

    #[cfg(any(test, debug_assertions))]
    pub fn is_moderator(&self, headers: &HeaderMap) -> bool {
        // The host's renderer proves it is the host with the secret only it can read; guests are
        // handed the pairing code, never this secret.
        let presented = headers
            .get("x-host-secret")
            .and_then(|v| v.to_str().ok())
            .unwrap_or("");
        codes_match(&self.host_secret, presented)
    }

    fn create_pending(
        &self,
        name: &str,
        role: &str,
        client_ip: Option<String>,
        now: i64,
    ) -> String {
        let mut store = self.store.lock().unwrap();
        store.prune(now);
        if let Some(existing) = store.pending.iter_mut().find(|g| {
            g.status == Status::Pending
                && g.name.eq_ignore_ascii_case(name)
                && g.client_ip == client_ip
        }) {
            existing.requested_at = now;
            existing.expires_at = now + PENDING_TTL_MS;
            return existing.id.clone();
        }
        let id = uuid::Uuid::new_v4().to_string();
        store.pending.push(Pending {
            id: id.clone(),
            name: name.into(),
            role: role.into(),
            client_ip,
            requested_at: now,
            expires_at: now + PENDING_TTL_MS,
            status: Status::Pending,
            approved_role: None,
            session_token: None,
        });
        if store.pending.len() > MAX_PENDING {
            let excess = store.pending.len() - MAX_PENDING;
            store.pending.drain(..excess);
        }
        id
    }

    fn check_code_rate_limit(&self, ip: std::net::IpAddr, now: i64) -> bool {
        let mut store = self.store.lock().unwrap();
        if let Some((start, count)) = store.code_failures.get_mut(&ip) {
            if now - *start >= 60_000 {
                *start = now;
                *count = 0;
            }
            return *count < 10;
        }
        true
    }

    fn record_code_failure(&self, ip: std::net::IpAddr, now: i64) {
        let mut store = self.store.lock().unwrap();
        if store.code_failures.len() >= 1024 && !store.code_failures.contains_key(&ip) {
            store
                .code_failures
                .retain(|_, (start, _)| now - *start < 60_000);
        }
        let entry = store.code_failures.entry(ip).or_insert((now, 0));
        if now - entry.0 >= 60_000 {
            entry.0 = now;
            entry.1 = 0;
        }
        entry.1 += 1;
    }

    /// Atomically check and mark an invite `jti` as consumed. Returns `false` if already used.
    fn try_consume_invite(&self, jti: &str) -> bool {
        let mut store = self.store.lock().unwrap();
        if store.consumed.iter().any(|seen| seen == jti) {
            return false;
        }
        store.consumed.push(jti.into());
        if store.consumed.len() > MAX_CONSUMED_INVITES {
            store.consumed.remove(0);
        }
        true
    }

    fn invite_consumed(&self, jti: &str) -> bool {
        self.store
            .lock()
            .unwrap()
            .consumed
            .iter()
            .any(|seen| seen == jti)
    }
}

pub(crate) fn now_ms() -> i64 {
    chrono::Utc::now().timestamp_millis()
}

fn html_escape(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}

fn error_page(status: StatusCode, message: &str) -> Response {
    let body = format!(
        "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" \
         content=\"width=device-width,initial-scale=1\"><title>Invitation — Data Navigator</title>\
         </head><body style=\"font-family:system-ui,sans-serif;max-width:28rem;margin:4rem auto;\
         padding:1.5rem\"><h1 style=\"font-size:1.1rem\">{}</h1><p>Ask the host to send a new \
         invite link, or try opening the original one again.</p></body></html>",
        html_escape(message)
    );
    (status, Html(body)).into_response()
}

fn json_no_store(status: StatusCode, body: Value) -> Response {
    let mut response = (status, Json(body)).into_response();
    response
        .headers_mut()
        .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    response
}

fn client_ip(_headers: &HeaderMap, peer: SocketAddr) -> Option<String> {
    // Always bind to the direct TCP peer IP; never trust spoofable X-Forwarded-For on LAN.
    Some(peer.ip().to_string())
}

fn with_guest_security_headers(mut response: Response) -> Response {
    let h = response.headers_mut();
    h.insert(
        header::HeaderName::from_static("x-frame-options"),
        HeaderValue::from_static("DENY"),
    );
    h.insert(
        header::HeaderName::from_static("x-content-type-options"),
        HeaderValue::from_static("nosniff"),
    );
    h.insert(
        header::HeaderName::from_static("content-security-policy"),
        HeaderValue::from_static(
            "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'",
        ),
    );
    response
}

#[derive(Deserialize)]
struct TokenQuery {
    token: Option<String>,
}

async fn join_page(
    State(guests): State<Arc<GuestJoin>>,
    Query(query): Query<TokenQuery>,
) -> Response {
    let Some(token) = query.token.filter(|t| !t.is_empty()) else {
        return error_page(StatusCode::BAD_REQUEST, "Missing invite token.");
    };
    let Some(payload) = verify_jwt(
        &token,
        "dn-invite",
        "guest-invite",
        now_ms(),
        &guests.host_secret,
    ) else {
        return error_page(
            StatusCode::UNAUTHORIZED,
            "Invite token is invalid or expired.",
        );
    };
    let Some(jti) = payload["jti"].as_str().filter(|s| !s.is_empty()) else {
        return error_page(StatusCode::UNAUTHORIZED, "Invite token is missing an ID.");
    };
    if payload["room"].as_str().is_some_and(|r| r != guests.room) {
        return error_page(
            StatusCode::UNAUTHORIZED,
            "Invite token is for a different room.",
        );
    }
    if guests.invite_consumed(jti) {
        return error_page(
            StatusCode::GONE,
            "This invite has already been used. Ask the host for a new one.",
        );
    }
    let role = payload["defaultRole"].as_str().unwrap_or("viewer");
    let page = format!(
        "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" \
         content=\"width=device-width,initial-scale=1\"><title>Join session — Data Navigator</title>\
         </head><body style=\"font-family:system-ui,sans-serif;max-width:28rem;margin:4rem auto;\
         padding:1.5rem\"><h1 style=\"font-size:1.2rem\">Join the host's session</h1><p>Enter your \
         name and the pairing code the host showed you.</p><form method=\"POST\" \
         action=\"/guest/join\" autocomplete=\"off\" style=\"display:flex;flex-direction:column;\
         gap:.75rem\"><input type=\"hidden\" name=\"token\" value=\"{}\"><label>Your name \
         <input name=\"name\" required maxlength=\"48\"></label><label>Pairing code <input \
         name=\"pairingCode\" required maxlength=\"32\" inputmode=\"numeric\"></label><button \
         type=\"submit\">Join session</button></form><p>Default role: {}. The host can change it \
         after you join.</p></body></html>",
        html_escape(&token),
        html_escape(role)
    );
    with_guest_security_headers(Html(page).into_response())
}

#[derive(Deserialize)]
struct JoinForm {
    token: String,
    name: String,
    #[serde(rename = "pairingCode")]
    pairing_code: String,
}

async fn join_submit(
    State(guests): State<Arc<GuestJoin>>,
    ConnectInfo(peer): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    Form(form): Form<JoinForm>,
) -> Response {
    let (name, code) = (form.name.trim(), form.pairing_code.trim());
    if name.is_empty() || code.is_empty() {
        return error_page(
            StatusCode::BAD_REQUEST,
            "Name and pairing code are required.",
        );
    }
    let now = now_ms();
    if !guests.check_code_rate_limit(peer.ip(), now) {
        return error_page(
            StatusCode::TOO_MANY_REQUESTS,
            "Too many failed pairing attempts. Please wait a minute and try again.",
        );
    }
    let Some(payload) = verify_jwt(
        &form.token,
        "dn-invite",
        "guest-invite",
        now,
        &guests.host_secret,
    ) else {
        guests.record_code_failure(peer.ip(), now);
        return error_page(
            StatusCode::UNAUTHORIZED,
            "Invite token is invalid or expired.",
        );
    };
    if payload["room"].as_str().is_some_and(|r| r != guests.room) {
        return error_page(
            StatusCode::UNAUTHORIZED,
            "Invite token is for a different room.",
        );
    }
    // The typed code is checked against the hub's own code; an invite never has to contain it.
    if !codes_match(&guests.pairing_code, code) {
        guests.record_code_failure(peer.ip(), now);
        return error_page(
            StatusCode::UNAUTHORIZED,
            "Pairing code does not match the host.",
        );
    }
    let Some(jti) = payload["jti"].as_str().filter(|s| !s.is_empty()) else {
        return error_page(StatusCode::UNAUTHORIZED, "Invite token is missing an ID.");
    };
    if !guests.try_consume_invite(jti) {
        return error_page(
            StatusCode::GONE,
            "This invite has already been used. Ask the host for a new one.",
        );
    }
    let role = payload["defaultRole"]
        .as_str()
        .filter(|r| ROLES.contains(r))
        .unwrap_or("viewer");
    let id = guests.create_pending(name, role, client_ip(&headers, peer), now);
    Redirect::to(&format!("/guest/waiting?id={id}")).into_response()
}

/// Self-contained waiting page: polls the host's decision, then activates the approved session.
pub fn waiting_fallback() -> Html<&'static str> {
    Html(WAITING_HTML)
}

const WAITING_HTML: &str = r#"<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Waiting — Data Navigator</title></head>
<body style="font-family:system-ui,sans-serif;max-width:28rem;margin:4rem auto;padding:1.5rem">
<h1 id="t" style="font-size:1.2rem">Waiting for the host to approve you…</h1><pre id="o"></pre>
<script>
const id = new URLSearchParams(location.search).get("id");
const t = document.getElementById("t"), o = document.getElementById("o");
async function tick() {
  const r = await fetch("/api/guest/status?id=" + encodeURIComponent(id), { cache: "no-store" });
  const d = await r.json().catch(() => ({}));
  if (d.status === "approved") {
    const a = await fetch("/api/guest/accept", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pendingId: id }) });
    const s = await a.json().catch(() => ({}));
    t.textContent = a.ok ? "Approved as " + s.role : "Could not connect (" + a.status + ")";
    if (a.ok) o.textContent = "Room: " + s.room + "\nHub: " + s.url;
    return;
  }
  if (d.status === "denied") { t.textContent = "The host declined your request."; return; }
  if (r.status === 410 || d.status === "expired") { t.textContent = "This request expired."; return; }
  setTimeout(tick, 2000);
}
id ? tick() : (t.textContent = "Missing request id.");
</script></body></html>"#;

#[derive(Deserialize)]
struct IdQuery {
    id: Option<String>,
}

async fn status_handler(
    State(guests): State<Arc<GuestJoin>>,
    ConnectInfo(peer): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    Query(query): Query<IdQuery>,
) -> Response {
    let Some(id) = query.id.filter(|id| !id.is_empty()) else {
        return json_no_store(StatusCode::BAD_REQUEST, json!({"status": "missing-id"}));
    };
    let mut store = guests.store.lock().unwrap();
    store.prune(now_ms());
    let Some(guest) = store.pending.iter().find(|g| g.id == id) else {
        return json_no_store(StatusCode::GONE, json!({"status": "expired"}));
    };
    if guest.client_ip.is_some() && guest.client_ip != client_ip(&headers, peer) {
        return json_no_store(StatusCode::FORBIDDEN, json!({"error": "wrong device"}));
    }
    match (guest.status, &guest.session_token) {
        (Status::Approved, Some(token)) => json_no_store(
            StatusCode::OK,
            json!({"status": "approved", "approvedRole": guest.approved_role, "name": guest.name, "sessionToken": token}),
        ),
        (Status::Denied, _) => json_no_store(StatusCode::OK, json!({"status": "denied"})),
        _ => json_no_store(
            StatusCode::OK,
            json!({"status": "pending", "name": guest.name, "defaultRole": guest.role}),
        ),
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct AcceptBody {
    pending_id: Option<String>,
}

async fn accept_handler(
    State(guests): State<Arc<GuestJoin>>,
    ConnectInfo(peer): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    Json(body): Json<AcceptBody>,
) -> Response {
    let Some(id) = body.pending_id else {
        return json_no_store(StatusCode::BAD_REQUEST, json!({"error": "invalid body"}));
    };
    let token = {
        let mut store = guests.store.lock().unwrap();
        store.prune(now_ms());
        let Some(guest) = store.pending.iter().find(|g| g.id == id) else {
            return json_no_store(StatusCode::GONE, json!({"error": "expired"}));
        };
        if guest.client_ip.is_some() && guest.client_ip != client_ip(&headers, peer) {
            return json_no_store(StatusCode::FORBIDDEN, json!({"error": "wrong device"}));
        }
        let (Status::Approved, Some(token)) = (guest.status, guest.session_token.clone()) else {
            return json_no_store(StatusCode::CONFLICT, json!({"error": "not approved"}));
        };
        token
    };
    let Some(session) = verify_jwt(
        &token,
        "dn-session",
        "guest-session",
        now_ms(),
        &guests.host_secret,
    ) else {
        return json_no_store(StatusCode::UNAUTHORIZED, json!({"error": "invalid token"}));
    };
    let host = headers
        .get(header::HOST)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("127.0.0.1");
    let mut response = json_no_store(
        StatusCode::OK,
        json!({
            "ok": true, "name": session["name"], "role": session["role"], "room": session["room"],
            "url": format!("{}://{host}", crate::collab_tls::ws_scheme()), "sessionToken": token.clone(),
            "permissions": session["permissions"],
        }),
    );
    if let Ok(cookie) = HeaderValue::from_str(&format!(
        "{GUEST_COOKIE}={token}; HttpOnly; SameSite=Lax; Path=/{}",
        if crate::collab_tls::insecure_transport_allowed() {
            ""
        } else {
            "; Secure"
        }
    )) {
        response.headers_mut().append(header::SET_COOKIE, cookie);
    }
    response
}

#[cfg(any(test, debug_assertions))]
fn host_only() -> Response {
    json_no_store(StatusCode::UNAUTHORIZED, json!({"error": "unauthorized"}))
}

type Refusal = (StatusCode, &'static str);

impl GuestJoin {
    /// Guests waiting for a decision, oldest first.
    pub fn pending_list(&self) -> Vec<Value> {
        let mut store = self.store.lock().unwrap();
        store.prune(now_ms());
        let mut waiting: Vec<&Pending> = store
            .pending
            .iter()
            .filter(|g| g.status == Status::Pending)
            .collect();
        waiting.sort_by_key(|g| g.requested_at);
        waiting
            .iter()
            .map(|g| json!({"id": g.id, "name": g.name, "role": g.role, "requestedAt": g.requested_at}))
            .collect()
    }

    /// Approves one pending guest with the chosen role and permissions and signs their session.
    pub fn approve(&self, id: &str, role: &str, permissions: &[Value]) -> Result<Value, Refusal> {
        if !ROLES.contains(&role) {
            return Err((StatusCode::BAD_REQUEST, "invalid role"));
        }
        let granted: Vec<&str> = permissions
            .iter()
            .filter_map(Value::as_str)
            .filter(|p| GUEST_PERMISSIONS.contains(p))
            .collect();
        if granted.is_empty() {
            return Err((StatusCode::BAD_REQUEST, "at least one permission required"));
        }
        if !granted.contains(&"viewReports") {
            return Err((StatusCode::BAD_REQUEST, "viewReports is required"));
        }
        let now = now_ms();
        let mut store = self.store.lock().unwrap();
        store.prune(now);
        let Some(guest) = store.pending.iter_mut().find(|g| g.id == id) else {
            return Err((StatusCode::GONE, "expired"));
        };
        if guest.status != Status::Pending {
            return Err((StatusCode::CONFLICT, "already resolved"));
        }
        let sub = format!("guest-{}", uuid::Uuid::new_v4());
        let expires = next_local_midnight_ms(now);
        let token = sign_jwt(
            "dn-session",
            "guest-session",
            json!({
                "sub": sub, "room": self.room, "role": role,
                "name": guest.name, "permissions": granted,
            }),
            expires,
            now,
            &self.host_secret,
        );
        guest.status = Status::Approved;
        guest.approved_role = Some(role.to_string());
        guest.session_token = Some(token.clone());
        guest.expires_at = now + RESOLVED_TTL_MS;
        let name = guest.name.clone();
        store.sessions.push(ActiveSession {
            sub: sub.clone(),
            name,
            role: role.to_string(),
            expires_at: expires,
        });
        Ok(json!({
            "ok": true, "sessionToken": token, "role": role, "permissions": granted,
            "grantedAll": granted.len() == GUEST_PERMISSIONS.len(), "sub": sub,
        }))
    }

    pub fn deny(&self, id: &str) -> Result<(), Refusal> {
        let now = now_ms();
        let mut store = self.store.lock().unwrap();
        store.prune(now);
        match store
            .pending
            .iter_mut()
            .find(|g| g.id == id && g.status == Status::Pending)
        {
            Some(guest) => {
                guest.status = Status::Denied;
                guest.expires_at = now + RESOLVED_TTL_MS;
                Ok(())
            }
            None => Err((StatusCode::GONE, "not found or resolved")),
        }
    }

    /// Approved guest sessions that are still within their lifetime.
    pub fn active_sessions(&self) -> Vec<Value> {
        let now = now_ms();
        let mut store = self.store.lock().unwrap();
        store.sessions.retain(|s| s.expires_at > now);
        store
            .sessions
            .iter()
            .map(|s| json!({"sub": s.sub, "name": s.name, "role": s.role, "expiresAt": s.expires_at}))
            .collect()
    }

    pub fn forget_session(&self, sub: &str) {
        self.store.lock().unwrap().sessions.retain(|s| s.sub != sub);
    }
}

#[cfg(any(test, debug_assertions))]
fn refused(refusal: Refusal) -> Response {
    json_no_store(refusal.0, json!({"error": refusal.1}))
}

// Host moderation over HTTP exists for the debug probe only; release builds moderate through the
// host's own IPC commands, so the host secret never travels over the network.
#[cfg(any(test, debug_assertions))]
async fn pending_handler(State(guests): State<Arc<GuestJoin>>, headers: HeaderMap) -> Response {
    if !guests.is_moderator(&headers) {
        return host_only();
    }
    json_no_store(StatusCode::OK, json!({"guests": guests.pending_list()}))
}

#[cfg(any(test, debug_assertions))]
#[derive(Deserialize)]
struct ApproveBody {
    id: Option<String>,
    role: Option<String>,
    permissions: Option<Vec<Value>>,
}

#[cfg(any(test, debug_assertions))]
async fn approve_handler(
    State(guests): State<Arc<GuestJoin>>,
    headers: HeaderMap,
    Json(body): Json<ApproveBody>,
) -> Response {
    if !guests.is_moderator(&headers) {
        return host_only();
    }
    let (Some(id), Some(role)) = (body.id, body.role) else {
        return json_no_store(StatusCode::BAD_REQUEST, json!({"error": "missing fields"}));
    };
    match guests.approve(&id, &role, &body.permissions.unwrap_or_default()) {
        Ok(value) => json_no_store(StatusCode::OK, value),
        Err(refusal) => refused(refusal),
    }
}

#[cfg(any(test, debug_assertions))]
#[derive(Deserialize)]
struct DenyBody {
    id: Option<String>,
}

#[cfg(any(test, debug_assertions))]
async fn deny_handler(
    State(guests): State<Arc<GuestJoin>>,
    headers: HeaderMap,
    Json(body): Json<DenyBody>,
) -> Response {
    if !guests.is_moderator(&headers) {
        return host_only();
    }
    let Some(id) = body.id else {
        return json_no_store(StatusCode::BAD_REQUEST, json!({"error": "missing id"}));
    };
    match guests.deny(&id) {
        Ok(()) => json_no_store(StatusCode::OK, json!({"ok": true})),
        Err(refusal) => refused(refusal),
    }
}

/// Routes for the guest invitation flow; merged into the hub router.
pub fn guest_router(guests: Arc<GuestJoin>) -> Router {
    let router = Router::new()
        .route("/guest/join", get(join_page).post(join_submit))
        .route("/api/guest/status", get(status_handler))
        .route("/api/guest/accept", post(accept_handler));
    #[cfg(any(test, debug_assertions))]
    let router = router
        .route("/api/guest/pending", get(pending_handler))
        .route("/api/guest/approve", post(approve_handler))
        .route("/api/guest/deny", post(deny_handler));
    router.with_state(guests)
}

#[cfg(test)]
mod tests {
    use super::*;

    const SECRET: &str = "synthetic-host-secret";

    fn invite(code: &str, exp_offset: i64) -> String {
        sign_jwt(
            "dn-invite",
            "guest-invite",
            json!({"sub": "host", "room": "r", "defaultRole": "editor", "pairingCode": code}),
            now_ms() + exp_offset,
            now_ms(),
            SECRET,
        )
    }

    #[test]
    fn invite_tokens_verify_only_with_the_host_secret_type_audience_and_unexpired() {
        let good = invite("482913", 3_600_000);
        assert!(verify_jwt(&good, "dn-invite", "guest-invite", now_ms(), SECRET).is_some());
        let checks = [
            verify_jwt(&good, "dn-invite", "guest-invite", now_ms(), "other"),
            verify_jwt(&good, "dn-session", "guest-invite", now_ms(), SECRET),
            verify_jwt(&good, "dn-invite", "guest-session", now_ms(), SECRET),
            verify_jwt(
                &invite("1", -1),
                "dn-invite",
                "guest-invite",
                now_ms(),
                SECRET,
            ),
            verify_jwt("a.b", "dn-invite", "guest-invite", now_ms(), SECRET),
        ];
        assert!(checks.iter().all(Option::is_none));
    }

    #[test]
    fn renderer_signed_tokens_verify() {
        // Produced by signInviteToken (packages/collaboration lan.ts) with secret "synthetic-host-secret"
        // semantics: HS256 over base64url(header).base64url(payload); reproduce the same bytes here.
        let header = URL_SAFE_NO_PAD.encode(r#"{"alg":"HS256","typ":"dn-invite"}"#);
        let payload = URL_SAFE_NO_PAD.encode(format!(
            r#"{{"iss":"data-navigator","aud":"guest-invite","jti":"j","iat":1,"exp":{},"room":"r","defaultRole":"viewer","pairingCode":"1"}}"#,
            now_ms() + 60_000
        ));
        let mut mac = HmacSha256::new_from_slice(SECRET.as_bytes()).unwrap();
        mac.update(format!("{header}.{payload}").as_bytes());
        let token = format!(
            "{header}.{payload}.{}",
            URL_SAFE_NO_PAD.encode(mac.finalize().into_bytes())
        );
        assert!(verify_jwt(&token, "dn-invite", "guest-invite", now_ms(), SECRET).is_some());
    }

    #[test]
    fn pending_requests_merge_per_name_and_device_and_are_capped() {
        let guests = GuestJoin::new(SECRET.into(), "r".into(), "482913".into());
        let ip = Some("10.0.0.2".to_string());
        let first = guests.create_pending("Alice", "editor", ip.clone(), 0);
        let again = guests.create_pending("alice", "editor", ip.clone(), 10);
        let other_device = guests.create_pending("Alice", "editor", Some("10.0.0.3".into()), 10);
        assert_eq!((first == again, first == other_device), (true, false));
        for n in 0..120 {
            guests.create_pending(&format!("g{n}"), "viewer", None, 20);
        }
        assert_eq!(guests.store.lock().unwrap().pending.len(), MAX_PENDING);
        // Past the 5 minute TTL everything expires.
        guests.create_pending("late", "viewer", None, PENDING_TTL_MS + 1_000_000);
        assert_eq!(guests.store.lock().unwrap().pending.len(), 1);
    }

    #[test]
    fn session_expiry_is_the_next_local_midnight() {
        let now = now_ms();
        let midnight = next_local_midnight_ms(now);
        assert!(midnight > now && midnight - now <= 25 * 3600 * 1000);
    }

    #[test]
    fn moderation_needs_the_host_secret_not_the_pairing_code() {
        let guests = GuestJoin::new(SECRET.into(), "r".into(), "482913".into());
        let mut headers = HeaderMap::new();
        assert!(!guests.is_moderator(&headers));
        headers.insert("x-host-secret", HeaderValue::from_static("482913"));
        assert!(!guests.is_moderator(&headers));
        headers.insert("x-host-secret", HeaderValue::from_static(SECRET));
        assert!(guests.is_moderator(&headers));
    }
}
