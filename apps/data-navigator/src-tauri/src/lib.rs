mod ai_runtime;
mod auth;
pub use dn_security::auth_crypto;
mod chat;
mod collab;
pub use dn_collab::{collab_guest, collab_guest_ui, collab_hub, collab_sidecar, collab_tls};
mod duckdb_engine;
mod fs_ops;
mod model_fit;
mod models;
mod moudir_skills;
mod office_io;
mod operations_metrics;
mod operations_workflows;
mod pyodide;
mod rpc;
mod sandbox;
mod search_rag;
pub use dn_security::secret_custody;
mod settings;
mod state;
mod telecom_spec;
mod typst_report;

use state::{AppState, RuntimeMode};
use tauri::{Manager, State};

#[tauri::command]
fn runtime_get_mode(state: State<'_, AppState>) -> Result<RuntimeMode, String> {
    let guard = state
        .runtime_mode
        .read()
        .map_err(|_| "Runtime mode lock poisoned".to_string())?;
    Ok(*guard)
}

#[tauri::command]
fn runtime_set_mode(mode: RuntimeMode, state: State<'_, AppState>) -> Result<RuntimeMode, String> {
    state.ensure_unlocked()?;
    {
        let mut guard = state
            .runtime_mode
            .write()
            .map_err(|_| "Runtime mode lock poisoned".to_string())?;
        *guard = mode;
    }
    if mode == RuntimeMode::Offline {
        // Switching to Offline immediately tears down any active LAN collab server.
        if let Ok(mut collab) = state.collab.lock() {
            if let Some(tx) = collab.shutdown_tx.take() {
                let _ = tx.send(true);
            }
            collab.running = false;
            collab.port = 0;
        }
    }
    Ok(mode)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.show();
                let _ = win.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_orpc::init(rpc::build_router(), |app| {
            rpc::AppRpcCtx { app: app.clone() }
        }));
    #[cfg(all(debug_assertions, feature = "pilot"))]
    let builder = builder.plugin(tauri_plugin_pilot::init());
    // Embedded WebDriver server for native E2E journeys. Compiled only with
    // --features webdriver and started only when the harness sets
    // TAURI_WEBDRIVER_PORT, so normal launches never open the port.
    #[cfg(feature = "webdriver")]
    let builder = match std::env::var("TAURI_WEBDRIVER_PORT")
        .ok()
        .and_then(|port| port.parse::<u16>().ok())
    {
        Some(port) => builder.plugin(tauri_plugin_wdio_webdriver::init_with_port(port)),
        None => builder,
    };
    builder
        .register_uri_scheme_protocol("pyodide", |ctx, request| {
            let app = ctx.app_handle();
            if let Some(state) = app.try_state::<AppState>() {
                if state.ensure_unlocked().is_err() {
                    return tauri::http::Response::builder()
                        .status(403)
                        .body(b"Application is locked".to_vec())
                        .unwrap_or_default();
                }
                pyodide::handle_pyodide_protocol(&state.data_dir, request)
            } else {
                tauri::http::Response::builder()
                    .status(503)
                    .body(b"App state not initialized".to_vec())
                    .unwrap_or_default()
            }
        })
        .setup(|app| {
            let data_dir = if let Ok(custom) = std::env::var("APP_USER_DATA") {
                std::path::PathBuf::from(custom)
            } else {
                app.path()
                    .app_data_dir()
                    .map_err(|e| format!("Could not resolve app data dir: {e}"))?
            };
            let app_state = AppState::new(data_dir)?;
            app.manage(app_state);
            Ok(())
        })
        .on_window_event(|window, event| match event {
            tauri::WindowEvent::DragDrop(tauri::DragDropEvent::Drop { paths, .. }) => {
                // Trust OS-delivered native file drops and grant them for DuckDB import.
                if let Some(state) = window.try_state::<AppState>() {
                    if let Ok(mut granted) = state.granted_paths.lock() {
                        for p in paths {
                            if let Ok(canon) = p.canonicalize() {
                                granted.insert(canon);
                            }
                        }
                    }
                }
            }
            tauri::WindowEvent::Destroyed => {
                // Guarantee clean shutdown of any embedded LAN server & llama-server sidecar.
                if let Some(state) = window.try_state::<AppState>() {
                    if let Ok(mut collab) = state.collab.lock() {
                        if let Some(tx) = collab.shutdown_tx.take() {
                            let _ = tx.send(true);
                        }
                    }
                    if let Ok(mut llama) = state.llama.try_lock() {
                        llama.shutdown();
                    }
                }
            }
            _ => {}
        })
        .invoke_handler(tauri::generate_handler![
            runtime_get_mode,
            runtime_set_mode,
            auth::auth_has_owner,
            auth::auth_db_status,
            auth::vault_retry,
            auth::auth_recover_key,
            auth::auth_get_owner_info,
            auth::auth_is_locked,
            auth::auth_lock,
            auth::auth_sign_up,
            auth::auth_login,
            auth::auth_get_session,
            auth::auth_logout,
            auth::auth_change_password,
            settings::settings_get,
            settings::settings_set,
            settings::settings_delete,
            settings::settings_export,
            settings::analytics_record_audit,
            settings::analytics_get_audit_logs,
            settings::analytics_snapshots_save,
            settings::analytics_snapshots_list,
            settings::analytics_snapshots_get,
            settings::analytics_snapshots_delete,
            pyodide::pyodide_status,
            pyodide::pyodide_download,
            pyodide::pyodide_cancel,
            pyodide::pyodide_version,
            chat::chat_history_create,
            chat::chat_history_list,
            chat::chat_history_rename,
            chat::chat_history_pin,
            chat::chat_history_set_model,
            chat::chat_history_delete,
            chat::chat_history_append_message,
            chat::chat_history_messages,
            chat::chat_scope_get,
            chat::chat_scope_set,
            chat::analysis_result_get,
            chat::analysis_result_ref_add,
            chat::analysis_result_ref_remove,
            operations_metrics::moudir_register_turn_recipes,
            operations_workflows::investigation_get,
            operations_workflows::brief_list,
            operations_workflows::brief_get,
            operations_workflows::brief_save_revision,
            operations_workflows::brief_action_update,
            operations_workflows::source_family_bind,
            operations_workflows::saved_analysis_create,
            operations_workflows::saved_analysis_set_refresh,
            operations_workflows::refresh_on_import_committed,
            operations_workflows::refresh_run_list,
            operations_workflows::refresh_run_cancel,
            operations_workflows::refresh_adopt,
            fs_ops::fs_get_data_dir,
            fs_ops::fs_read_file,
            fs_ops::fs_write_file,
            fs_ops::fs_delete_file,
            fs_ops::fs_file_exists,
            fs_ops::fs_list_files,
            fs_ops::fs_list_files_recursive,
            fs_ops::fs_open_dialog,
            fs_ops::fs_save_dialog,
            duckdb_engine::duckdb_init,
            duckdb_engine::duckdb_get_status,
            duckdb_engine::duckdb_list_datasets,
            duckdb_engine::duckdb_register_csv_path,
            duckdb_engine::duckdb_register_parquet_path,
            duckdb_engine::duckdb_preview_dataset,
            duckdb_engine::duckdb_summarize_dataset,
            duckdb_engine::duckdb_export_dataset,
            duckdb_engine::duckdb_delete_dataset,
            duckdb_engine::duckdb_get_query_metrics,
            duckdb_engine::duckdb_clear_query_metrics,
            duckdb_engine::duckdb_run_read_only_query,
            duckdb_engine::duckdb_run_read_only_query_arrow,
            duckdb_engine::duckdb_profile_column_detail,
            duckdb_engine::duckdb_count_rows,
            duckdb_engine::duckdb_fetch_keyset_page,
            duckdb_engine::duckdb_cancel_queries,
            duckdb_engine::duckdb_snapshot_dataset_version,
            duckdb_engine::duckdb_list_dataset_versions,
            model_fit::models_hardware_profile,
            model_fit::models_recommend_fit,
            office_io::excel_list_sheets,
            office_io::excel_export_dataset,
            office_io::svg_render_to_png,
            typst_report::pdf_export_typst_report,
            search_rag::rag_index_document,
            search_rag::rag_delete_document,
            search_rag::rag_search,
            sandbox::sandbox_status,
            sandbox::sandbox_run_python,
            ai_runtime::chat_session_run_ralph_loop,
            telecom_spec::telecom_spec_load,
            telecom_spec::telecom_spec_preview,
            telecom_spec::telecom_spec_save,
            telecom_spec::telecom_spec_reset,
            models::models_list_presence,
            models::llama_list_models,
            models::models_download,
            models::models_abort,
            models::models_delete,
            ai_runtime::llama_is_available,
            ai_runtime::llama_ensure_model,
            ai_runtime::llama_generate,
            ai_runtime::llama_generate_structured,
            ai_runtime::llama_abort,
            ai_runtime::llama_unload,
            ai_runtime::embed_ensure_model,
            ai_runtime::embed_one,
            ai_runtime::embed_batch,
            ai_runtime::chat_session_open,
            ai_runtime::chat_session_prompt,
            ai_runtime::chat_session_history,
            ai_runtime::chat_session_title,
            ai_runtime::chat_session_follow_ups,
            ai_runtime::chat_session_dispose,
            collab::collab_start,
            collab::collab_stop,
            collab::collab_status,
            collab::collab_get_host_secret,
            collab::collab_guest_pending,
            collab::collab_guest_resolve,
            collab::collab_guest_sessions,
            collab::collab_guest_revoke,
            collab::collab_tls_status,
            collab::collab_provision_tls,
            collab::collab_export_guest_trust,
            collab::collab_discover_peers,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Data Navigator");
}
