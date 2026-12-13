//! Narrow delivery of the browser guest experience from the host's embedded renderer.
//!
//! Browser guests need exactly three kinds of resource: the waiting page, the collaborative page,
//! and the hashed static assets those pages import. Everything else is a 404 whether or not the
//! embedded bundle contains it. The pages come from the app's own embedded assets (read-only, in
//! memory), never from a directory on disk, so there is no filesystem traversal surface.

use axum::http::{HeaderMap, header};

/// Source of the app's embedded renderer assets (Tauri's asset resolver in production).
pub trait AssetSource: Send + Sync {
    /// Bytes and MIME type for an embedded asset path such as `/guest/waiting`.
    fn get(&self, path: &str) -> Option<(Vec<u8>, String)>;
}

#[derive(Debug, PartialEq, Eq)]
pub enum Class {
    /// Reachable without a session (the waiting page needs only the pending request id; static
    /// assets are public application code, never secrets).
    Public,
    /// Needs a verified, unrevoked guest session cookie.
    Session,
    /// Not part of the guest surface.
    Denied,
}

const STATIC_EXTENSIONS: [&str; 8] = ["js", "css", "woff2", "woff", "svg", "png", "jpg", "ico"];

/// Classifies a request path. Pure and total: anything unexpected is `Denied`.
pub fn classify(path: &str) -> Class {
    if path.len() > 256 || !path.starts_with('/') {
        return Class::Denied;
    }
    let plain = path.bytes().all(|b| {
        b.is_ascii_alphanumeric() || matches!(b, b'/' | b'.' | b'_' | b'-' | b'~' | b'@' | b'+')
    });
    if !plain || path.contains("..") || path.contains("//") {
        return Class::Denied;
    }
    match path {
        "/guest/waiting" => Class::Public,
        "/dashboard/collaborative" => Class::Session,
        _ => {
            let static_rest = path
                .strip_prefix("/assets/")
                .or_else(|| path.strip_prefix("/_next/static/"));
            match static_rest {
                Some(rest) if !rest.is_empty() && !rest.ends_with('/') => {
                    let ext = rest.rsplit('.').next().unwrap_or("");
                    if rest.contains('.') && STATIC_EXTENSIONS.contains(&ext) {
                        Class::Public
                    } else {
                        Class::Denied
                    }
                }
                _ => Class::Denied,
            }
        }
    }
}

/// The guest session credential from the `dn_guest_session` cookie, if present.
pub fn session_cookie(headers: &HeaderMap) -> Option<String> {
    headers
        .get(header::COOKIE)?
        .to_str()
        .ok()?
        .split(';')
        .filter_map(|pair| pair.trim().split_once('='))
        .find(|(name, _)| *name == "dn_guest_session")
        .map(|(_, value)| value.to_string())
        .filter(|value| !value.is_empty())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_guest_pages_and_hashed_static_assets_are_reachable() {
        let reachable = [
            ("/guest/waiting", Class::Public),
            ("/dashboard/collaborative", Class::Session),
            ("/assets/index-1a2b3c.js", Class::Public),
            ("/assets/index-0f9e.css", Class::Public),
            ("/_next/static/chunks/app-1a2b3c.js", Class::Public),
            ("/_next/static/css/0f9e.css", Class::Public),
            ("/_next/static/media/font.woff2", Class::Public),
        ];
        for (path, class) in reachable {
            assert_eq!(classify(path), class, "{path}");
        }
        let denied = [
            "/",
            "/login",
            "/dashboard",
            "/dashboard/settings",
            "/dashboard/telecom-report/overview",
            "/api/guest/approve",
            "/lan/audit",
            "/guest/waiting/",
            "/guest/join.html",
            "/_next/static/",
            "/_next/static/chunks/",
            "/_next/static/chunks/app.js.map",
            "/_next/static/../../etc/passwd",
            "/_next/static/%2e%2e/secret.js",
            "/_next/static//x.js",
            "/_next/static/chunks/a.wasm",
            "/_next/data/build/x.json",
            "/_next/static/chunks/a\\b.js",
            "/_next/static/chunks/noextension",
            "guest/waiting",
            "/dashboard/collaborative/x",
            "/dashboard/collaborative.txt",
            "/favicon.ico",
            "/.env",
            "/out/auth.db",
        ];
        for path in denied {
            assert_eq!(classify(path), Class::Denied, "{path}");
        }
        assert_eq!(
            classify(&format!("/_next/static/{}.js", "a".repeat(300))),
            Class::Denied
        );
    }

    #[test]
    fn the_session_cookie_is_read_exactly() {
        let mut headers = HeaderMap::new();
        headers.insert(
            header::COOKIE,
            "theme=dark; dn_guest_session=abc.def.ghi; other=1"
                .parse()
                .unwrap(),
        );
        assert_eq!(session_cookie(&headers).as_deref(), Some("abc.def.ghi"));
        headers.insert(header::COOKIE, "xdn_guest_session=nope".parse().unwrap());
        assert_eq!(session_cookie(&headers), None);
    }
}
