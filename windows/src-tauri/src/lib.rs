mod apo;
mod commands;
#[cfg_attr(not(windows), allow(dead_code))]
mod dsp;
mod meter;

use commands::{load_settings, AppState};
use parking_lot::Mutex;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let settings_file = app.path().app_config_dir()?.join("settings.json");
            let metrics = meter::SharedMetrics::default();
            meter::start(metrics.clone());
            app.manage(AppState {
                settings: Mutex::new(load_settings(&settings_file)),
                settings_file,
                metrics,
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_snapshot,
            commands::apply_settings,
            commands::disconnect_engine,
            commands::get_metrics,
        ])
        .run(tauri::generate_context!())
        .expect("error while running OpenBass");
}
