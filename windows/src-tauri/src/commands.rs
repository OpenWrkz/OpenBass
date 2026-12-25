use crate::apo::EqualizerApo;
use crate::dsp::{chain_response_db, filter_chain, preamp_db, Metrics, Settings};
use crate::meter::SharedMetrics;
use parking_lot::Mutex;
use serde::Serialize;
use std::path::{Path, PathBuf};
use tauri::State;

pub struct AppState {
    pub settings: Mutex<Settings>,
    pub settings_file: PathBuf,
    pub metrics: SharedMetrics,
}

/// Points on the response curve, log-spaced from 20 Hz to 20 kHz.
const CURVE_POINTS: usize = 96;

#[derive(Serialize)]
pub struct Snapshot {
    settings: Settings,
    /// Equalizer APO is installed on this PC.
    engine_installed: bool,
    /// Equalizer APO is loading OpenBass's file.
    engine_connected: bool,
    preamp_db: f32,
    /// Gain in dB before the preamp, for drawing the curve.
    curve: Vec<f32>,
}

fn snapshot(settings: Settings) -> Snapshot {
    // Show the shape even while switched off, so it can be set up first.
    let chain = filter_chain(&Settings { enabled: true, ..settings.clone() });
    let engine = EqualizerApo::detect();
    Snapshot {
        engine_installed: engine.is_some(),
        engine_connected: engine.is_some_and(|e| e.is_connected()),
        preamp_db: preamp_db(&chain),
        curve: (0..CURVE_POINTS)
            .map(|i| 20.0 * 1000f32.powf(i as f32 / (CURVE_POINTS - 1) as f32))
            .map(|hz| chain_response_db(&chain, hz))
            .collect(),
        settings,
    }
}

pub fn load_settings(file: &Path) -> Settings {
    std::fs::read_to_string(file)
        .ok()
        .and_then(|text| serde_json::from_str::<Settings>(&text).ok())
        .unwrap_or_default()
        .sanitized()
}

fn save_settings(file: &Path, settings: &Settings) -> Result<(), String> {
    if let Some(dir) = file.parent() {
        std::fs::create_dir_all(dir).map_err(|e| format!("Couldn't save your settings: {e}"))?;
    }
    let text = serde_json::to_string_pretty(settings).map_err(|e| e.to_string())?;
    std::fs::write(file, text).map_err(|e| format!("Couldn't save your settings: {e}"))
}

#[tauri::command]
pub fn get_snapshot(state: State<'_, AppState>) -> Snapshot {
    snapshot(state.settings.lock().clone())
}

/// Save new settings and apply them to the PC's sound.
#[tauri::command]
pub fn apply_settings(settings: Settings, state: State<'_, AppState>) -> Result<Snapshot, String> {
    // Held throughout, so two quick changes can't be written out of order.
    let mut current = state.settings.lock();
    let mut next = settings.sanitized();
    match EqualizerApo::detect() {
        Some(engine) => engine.apply(&next)?,
        // Nothing can be on without the engine that does the work.
        None => next.enabled = false,
    }
    *current = next.clone();
    save_settings(&state.settings_file, &next)?;
    Ok(snapshot(next))
}

/// Switch off and remove every trace of OpenBass from Equalizer APO.
#[tauri::command]
pub fn disconnect_engine(state: State<'_, AppState>) -> Result<Snapshot, String> {
    let mut current = state.settings.lock();
    if let Some(engine) = EqualizerApo::detect() {
        engine.disconnect()?;
    }
    current.enabled = false;
    save_settings(&state.settings_file, &current)?;
    Ok(snapshot(current.clone()))
}

#[tauri::command]
pub fn get_metrics(state: State<'_, AppState>) -> Metrics {
    state.metrics.read().clone()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn settings_survive_a_restart_and_bad_files_do_not_crash() {
        let file = std::env::temp_dir()
            .join(format!("openbass-settings-{}", std::process::id()))
            .join("settings.json");
        assert_eq!(load_settings(&file), Settings::default());

        let mut settings = Settings { enabled: true, level: 7, ..Default::default() };
        settings.bands[2] = 4.5;
        save_settings(&file, &settings).unwrap();
        assert_eq!(load_settings(&file), settings);

        std::fs::write(&file, r#"{"level": 99}"#).unwrap();
        assert_eq!(load_settings(&file).level, 10);
        std::fs::write(&file, "not json").unwrap();
        assert_eq!(load_settings(&file), Settings::default());
        let _ = std::fs::remove_dir_all(file.parent().unwrap());
    }
}
