mod audio_sessions;
mod commands;
mod dsp;
mod loopback;
mod state;

use commands::*;
use parking_lot::RwLock;
use state::{AppState, SharedState};
use std::sync::Arc;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let state: SharedState = Arc::new(RwLock::new(AppState::default()));

    #[cfg(windows)]
    {
        let loopback = state.read().loopback_service.clone();
        loopback.start_loopback_engine(state.clone());
    }

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(state)
        .invoke_handler(tauri::generate_handler![
            get_audio_state,
            set_boost_enabled,
            set_boost_level,
            set_earbreak_mode,
            set_eq_band,
            set_eq_preset,
            set_compressor,
            set_spatial,
            get_active_audio_sessions,
            set_app_boost,
            get_realtime_metrics
        ])
        .run(tauri::generate_context!())
        .expect("error while running OpenBass desktop application");
}
