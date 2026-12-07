/// Creates `path` empty with owner-only (0600) permissions when it does not exist, so the file
/// never exists with wider access, and tightens an existing file. Unix only; a no-op elsewhere.
/// This limits who can read the file, it is not encryption.
pub fn create_owner_only_file(path: &std::path::Path) -> Result<(), String> {
    #[cfg(unix)]
    {
        use std::os::unix::fs::{OpenOptionsExt, PermissionsExt};
        std::fs::OpenOptions::new()
            .write(true)
            .create(true)
            .truncate(false)
            .mode(0o600)
            .open(path)
            .map_err(|e| format!("Failed to create {}: {e}", path.display()))?;
        let meta = std::fs::metadata(path).map_err(|e| e.to_string())?;
        if meta.permissions().mode() & 0o077 != 0 {
            std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o600))
                .map_err(|e| format!("Failed to restrict {}: {e}", path.display()))?;
        }
    }
    #[cfg(not(unix))]
    {
        let _ = path;
    }
    Ok(())
}

/// Applies [`create_owner_only_file`] to a SQLite database and its `-wal`/`-shm`/`-journal`
/// siblings, which SQLite creates with the main file's mode but which may predate this call.
pub fn restrict_sqlite_files_to_owner(db_path: &std::path::Path) -> Result<(), String> {
    create_owner_only_file(db_path)?;
    for suffix in ["-wal", "-shm", "-journal"] {
        let mut sibling = db_path.as_os_str().to_owned();
        sibling.push(suffix);
        let sibling = std::path::PathBuf::from(sibling);
        if sibling.exists() {
            create_owner_only_file(&sibling)?;
        }
    }
    Ok(())
}

pub fn random_hex(bytes: usize) -> String {
    use rand::RngCore;
    let mut buf = vec![0u8; bytes];
    rand::thread_rng().fill_bytes(&mut buf);
    hex::encode(buf)
}
