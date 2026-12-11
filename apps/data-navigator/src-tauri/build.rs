use std::env;

fn main() {
    tauri_build::build();

    // Resolve any bundled native libraries relative to the executable so the
    // app launches without LD_LIBRARY_PATH (raw binary under tauri-driver in
    // CI, or a deb/AppImage install). DuckDB is statically bundled by
    // default; these rpaths are defense in depth for any dynamic dependency.
    let target_os = env::var("CARGO_CFG_TARGET_OS").unwrap_or_default();
    match target_os.as_str() {
        "linux" => {
            println!("cargo:rustc-link-arg=-Wl,-rpath,$ORIGIN");
            println!("cargo:rustc-link-arg=-Wl,-rpath,$ORIGIN/../lib");
            println!("cargo:rustc-link-arg=-Wl,-rpath,$ORIGIN/../lib/com.datanavigator.desktop");
        }
        "macos" => {
            println!("cargo:rustc-link-arg=-Wl,-rpath,@loader_path");
            println!("cargo:rustc-link-arg=-Wl,-rpath,@loader_path/../Frameworks");
            println!("cargo:rustc-link-arg=-Wl,-rpath,@loader_path/../Resources");
        }
        _ => {}
    }
}
