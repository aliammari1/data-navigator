//! Required TLS for the LAN hub (HTTPS and WSS on one port).
//!
//! Same trust model as the Electron-era hub: certificate material lives in a `collab-tls`
//! directory (`cert.pem`, `key.pem`, `rootCA.pem`, the mkcert layout), operator or mkcert material
//! is used as is, and `rootCA.pem` is what browser guests install to trust the host. When no
//! material exists the app generates a private per-install CA and a short-lived leaf for the host's
//! current addresses. Nothing here touches the operating system trust store: installing the root CA
//! is an explicit user action. There is no cleartext fallback in release builds.

use rcgen::{
    BasicConstraints, CertificateParams, DistinguishedName, DnType, ExtendedKeyUsagePurpose, IsCa,
    Issuer, KeyPair, KeyUsagePurpose, SanType,
};
use std::net::IpAddr;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use time::{Duration, OffsetDateTime};

const LEAF_VALID_DAYS: i64 = 365;
const CA_VALID_DAYS: i64 = 365 * 5;

#[derive(Clone)]
pub struct TlsMaterial {
    pub cert_pem: Vec<u8>,
    pub key_pem: Vec<u8>,
    pub root_ca_path: PathBuf,
}

impl Drop for TlsMaterial {
    fn drop(&mut self) {
        for byte in &mut self.key_pem {
            // Volatile writes stop the compiler from eliding the zeroing of the private key bytes.
            #[allow(unsafe_code, reason = "volatile zeroing of key material on drop")]
            unsafe {
                std::ptr::write_volatile(byte, 0);
            }
        }
        std::sync::atomic::compiler_fence(std::sync::atomic::Ordering::SeqCst);
    }
}

/// Cleartext is refused everywhere except a debug build that explicitly asks for it (the former
/// `DN_COLLAB_ALLOW_INSECURE_WS` developer hatch); release builds ignore the variable.
pub fn insecure_transport_allowed() -> bool {
    cfg!(debug_assertions) && std::env::var("DN_COLLAB_ALLOW_INSECURE_WS").is_ok_and(|v| v == "1")
}

pub fn ws_scheme() -> &'static str {
    if insecure_transport_allowed() {
        "ws"
    } else {
        "wss"
    }
}

pub fn install_crypto_provider() {
    static ONCE: OnceLock<()> = OnceLock::new();
    ONCE.get_or_init(|| {
        let _ = rustls::crypto::aws_lc_rs::default_provider().install_default();
    });
}

pub fn tls_directory(data_dir: &Path) -> PathBuf {
    data_dir.join("data-navigator").join("collab-tls")
}

fn shred_file(path: &Path) {
    if let Ok(meta) = std::fs::metadata(path) {
        if meta.is_file() {
            let zeros = vec![0u8; meta.len() as usize];
            let _ = std::fs::write(path, &zeros);
            let _ = std::fs::remove_file(path);
        }
    }
}

fn read_pem(path: &Path) -> Option<Vec<u8>> {
    std::fs::read(path).ok().filter(|b| !b.is_empty())
}

fn generated_marker(dir: &Path) -> PathBuf {
    dir.join("generated.json")
}

/// Material for `hosts`; generated material is renewed when the address set changes or the leaf is
/// close to expiry. Operator material (environment or files without our marker) is never rewritten.
pub fn ensure_material(
    dir: &Path,
    hosts: &[String],
    ca_keys: &dyn dn_security::auth_crypto::KeyStore,
) -> Result<TlsMaterial, String> {
    install_crypto_provider();
    if let (Ok(cert), Ok(key)) = (
        std::env::var("COLLAB_TLS_CERT"),
        std::env::var("COLLAB_TLS_KEY"),
    ) {
        let ca = std::env::var("COLLAB_TLS_CA").map_err(|_| {
            "COLLAB_TLS_CA is required with COLLAB_TLS_CERT so clients can verify the host."
                .to_string()
        })?;
        return Ok(TlsMaterial {
            cert_pem: std::fs::read(&cert).map_err(|e| format!("COLLAB_TLS_CERT: {e}"))?,
            key_pem: std::fs::read(&key).map_err(|e| format!("COLLAB_TLS_KEY: {e}"))?,
            root_ca_path: PathBuf::from(ca),
        });
    }
    std::fs::create_dir_all(dir).map_err(|e| format!("Cannot create {}: {e}", dir.display()))?;
    let root_path = dir.join("rootCA.pem");
    let (cert_path, key_path) = (dir.join("cert.pem"), dir.join("key.pem"));
    let marker = generated_marker(dir);

    let mut wanted: Vec<String> = hosts.to_vec();
    wanted.sort();
    wanted.dedup();

    // Operator or mkcert supplied material (no generated.json marker): keep exactly as given.
    if !marker.is_file() {
        if let (Some(cert_pem), Some(key_pem), Some(_)) = (
            read_pem(&cert_path),
            read_pem(&key_path),
            read_pem(&root_path),
        ) {
            return Ok(TlsMaterial {
                cert_pem,
                key_pem,
                root_ca_path: root_path,
            });
        }
    } else if key_path.is_file() {
        // Shred any plaintext generated leaf key left behind by an earlier build.
        shred_file(&key_path);
    }
    generate(dir, &wanted, ca_keys)
}

fn leaf_params(hosts: &[String]) -> Result<CertificateParams, String> {
    let mut sans = vec![SanType::DnsName(
        "localhost".try_into().map_err(|e| format!("{e}"))?,
    )];
    for host in hosts {
        match host.parse::<IpAddr>() {
            Ok(ip) => sans.push(SanType::IpAddress(ip)),
            Err(_) => sans.push(SanType::DnsName(
                host.clone().try_into().map_err(|e| format!("{e}"))?,
            )),
        }
    }
    sans.push(SanType::IpAddress("127.0.0.1".parse().expect("literal")));
    sans.push(SanType::IpAddress("::1".parse().expect("literal")));
    let mut params = CertificateParams::default();
    params.subject_alt_names = sans;
    params.distinguished_name = {
        let mut dn = DistinguishedName::new();
        dn.push(DnType::CommonName, "Data Navigator LAN hub");
        dn
    };
    params.extended_key_usages = vec![ExtendedKeyUsagePurpose::ServerAuth];
    params.key_usages = vec![KeyUsagePurpose::DigitalSignature];
    params.not_before = OffsetDateTime::now_utc() - Duration::minutes(5);
    params.not_after = OffsetDateTime::now_utc() + Duration::days(LEAF_VALID_DAYS);
    Ok(params)
}

fn generate(
    dir: &Path,
    hosts: &[String],
    ca_keys: &dyn dn_security::auth_crypto::KeyStore,
) -> Result<TlsMaterial, String> {
    // The CA key lives only in the OS keyring (a key file from an earlier build is imported once).
    let legacy_ca_key = dir.join("rootCA-key.pem");
    let root_path = dir.join("rootCA.pem");

    // Reuse an existing generated CA so guests that already trust it keep working.
    let stored_ca_key = dn_security::secret_custody::load_ca_key(ca_keys, &legacy_ca_key)?;
    let ca_key = match &stored_ca_key {
        Some(pem) => {
            KeyPair::from_pem(pem).map_err(|e| format!("Stored CA key is unreadable: {e}"))?
        }
        None => KeyPair::generate().map_err(|e| e.to_string())?,
    };
    let mut ca_params = CertificateParams::default();
    ca_params.is_ca = IsCa::Ca(BasicConstraints::Constrained(0));
    ca_params.key_usages = vec![KeyUsagePurpose::KeyCertSign, KeyUsagePurpose::CrlSign];
    ca_params.distinguished_name = {
        let mut dn = DistinguishedName::new();
        dn.push(DnType::CommonName, "Data Navigator local CA");
        dn.push(DnType::OrganizationName, "Data Navigator");
        dn
    };
    ca_params.not_before = OffsetDateTime::now_utc() - Duration::minutes(5);
    ca_params.not_after = OffsetDateTime::now_utc() + Duration::days(CA_VALID_DAYS);
    let ca_cert = ca_params.self_signed(&ca_key).map_err(|e| e.to_string())?;
    let issuer = Issuer::new(ca_params, &ca_key);
    if stored_ca_key.is_none() {
        ca_keys.set(&ca_key.serialize_pem())?;
    }
    if read_pem(&root_path).is_none() || stored_ca_key.is_none() {
        std::fs::write(&root_path, ca_cert.pem()).map_err(|e| e.to_string())?;
    }

    let leaf_key = KeyPair::generate().map_err(|e| e.to_string())?;
    let leaf = leaf_params(hosts)?
        .signed_by(&leaf_key, &issuer)
        .map_err(|e| e.to_string())?;
    let (cert_pem, key_pem) = (
        leaf.pem().into_bytes(),
        leaf_key.serialize_pem().into_bytes(),
    );
    std::fs::write(dir.join("cert.pem"), &cert_pem).map_err(|e| e.to_string())?;
    // The generated leaf private key stays memory-only (never written to key.pem on disk).
    let expires = (OffsetDateTime::now_utc() + Duration::days(LEAF_VALID_DAYS)).unix_timestamp();
    std::fs::write(
        generated_marker(dir),
        serde_json::json!({"hosts": hosts, "leafExpires": expires}).to_string(),
    )
    .map_err(|e| e.to_string())?;
    Ok(TlsMaterial {
        cert_pem,
        key_pem,
        root_ca_path: root_path,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use dn_security::auth_crypto::{KeyStore, MemoryKeyStore};

    fn dir() -> PathBuf {
        std::env::temp_dir().join(format!("dn-tls-{}", uuid::Uuid::new_v4()))
    }

    #[test]
    fn generates_a_private_ca_and_a_leaf_for_the_current_addresses() {
        let d = dir();
        let keys = MemoryKeyStore::new();
        let m = ensure_material(&d, &["192.168.1.20".into()], &keys).unwrap();
        let names = ["rootCA.pem", "cert.pem"]
            .iter()
            .all(|n| d.join(n).is_file());
        assert!(names && m.root_ca_path == d.join("rootCA.pem"));
        assert!(!d.join("key.pem").exists());
        assert!(!d.join("rootCA-key.pem").exists());
        assert!(String::from_utf8_lossy(&m.key_pem).contains("PRIVATE KEY"));
        assert!(
            keys.get()
                .unwrap()
                .is_some_and(|pem| pem.contains("PRIVATE KEY"))
        );
        let _ = std::fs::remove_dir_all(d);
    }

    #[test]
    fn ephemeral_leaf_keys_keep_the_same_ca_and_shred_prior_generated_key_file() {
        let d = dir();
        let keys = MemoryKeyStore::new();
        let first = ensure_material(&d, &["10.0.0.5".into()], &keys).unwrap();
        let ca_before = std::fs::read(d.join("rootCA.pem")).unwrap();
        // Simulate an earlier build that wrote a generated key.pem to disk.
        std::fs::write(d.join("key.pem"), "stale-generated-key").unwrap();
        let again = ensure_material(&d, &["10.0.0.5".into()], &keys).unwrap();
        assert_eq!(
            (
                first.key_pem == again.key_pem,
                d.join("key.pem").exists(),
                ca_before == std::fs::read(d.join("rootCA.pem")).unwrap(),
            ),
            (false, false, true)
        );
        let _ = std::fs::remove_dir_all(d);
    }

    #[test]
    fn operator_supplied_material_is_never_rewritten() {
        let d = dir();
        std::fs::create_dir_all(&d).unwrap();
        for n in ["cert.pem", "key.pem", "rootCA.pem"] {
            std::fs::write(d.join(n), format!("operator {n}")).unwrap();
        }
        let m = ensure_material(&d, &["10.0.0.5".into()], &MemoryKeyStore::new()).unwrap();
        assert_eq!(
            (
                m.cert_pem.clone(),
                std::fs::read_to_string(d.join("key.pem")).unwrap()
            ),
            (
                b"operator cert.pem".to_vec(),
                "operator key.pem".to_string()
            )
        );
        let _ = std::fs::remove_dir_all(d);
    }

    #[test]
    fn a_ca_key_file_from_an_earlier_build_moves_into_the_keyring_and_keeps_the_same_ca() {
        let d = dir();
        let first_keys = MemoryKeyStore::new();
        ensure_material(&d, &["10.0.0.5".into()], &first_keys).unwrap();
        // Recreate the earlier layout: key on disk, nothing in the keyring.
        let pem = first_keys.get().unwrap().unwrap();
        std::fs::write(d.join("rootCA-key.pem"), &pem).unwrap();
        let keys = MemoryKeyStore::new();
        ensure_material(&d, &["10.0.0.9".into()], &keys).unwrap();
        assert_eq!(
            (keys.get().unwrap(), d.join("rootCA-key.pem").exists()),
            (Some(pem.trim().to_string()), false)
        );
        let _ = std::fs::remove_dir_all(d);
    }

    #[test]
    fn without_a_keyring_no_ca_is_generated_and_a_key_file_is_left_untouched() {
        let d = dir();
        std::fs::create_dir_all(&d).unwrap();
        std::fs::write(d.join("rootCA-key.pem"), "legacy").unwrap();
        let keys = MemoryKeyStore::new();
        keys.unavailable
            .store(true, std::sync::atomic::Ordering::SeqCst);
        let outcome = ensure_material(&d, &["10.0.0.5".into()], &keys);
        assert_eq!(
            (
                outcome.is_err(),
                std::fs::read_to_string(d.join("rootCA-key.pem")).unwrap(),
                d.join("rootCA.pem").exists()
            ),
            (true, "legacy".to_string(), false)
        );
        let _ = std::fs::remove_dir_all(d);
    }
}
