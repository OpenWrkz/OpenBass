use crate::audio_sessions::AudioAppSession;
use crate::dsp::{CompressorSettings, EqSettings, RealtimeAudioMetrics, SpatialSettings};
use crate::state::{AppAudioState, SharedState};
use tauri::State;

#[tauri::command]
pub fn get_audio_state(state: State<'_, SharedState>) -> AppAudioState {
    let s = state.read();
    AppAudioState {
        is_enabled: s.is_enabled,
        boost_level: s.boost_level,
        is_earbreak: s.is_earbreak,
        eq: s.eq.clone(),
        compressor: s.compressor.clone(),
        spatial: s.spatial.clone(),
    }
}

#[tauri::command]
pub fn set_boost_enabled(enabled: bool, state: State<'_, SharedState>) -> AppAudioState {
    let mut s = state.write();
    s.is_enabled = enabled;
    if !enabled && s.is_earbreak {
        s.is_earbreak = false;
    }
    let boost_val = s.boost_level * 100;
    let is_eb = s.is_earbreak;
    s.dsp_engine.update_bass_boost(boost_val, is_eb);

    // Push enable/disable to all enabled sessions
    let master = s.boost_level;
    let is_on = s.is_enabled;
    s.session_registry.apply_master_level(master, is_on);

    AppAudioState {
        is_enabled: s.is_enabled,
        boost_level: s.boost_level,
        is_earbreak: s.is_earbreak,
        eq: s.eq.clone(),
        compressor: s.compressor.clone(),
        spatial: s.spatial.clone(),
    }
}

#[tauri::command]
pub fn set_boost_level(level: u32, state: State<'_, SharedState>) -> AppAudioState {
    let mut s = state.write();
    let normalized = if level > 10 { (level / 100).min(10) } else { level.min(10) };
    s.boost_level = normalized;
    s.is_earbreak = false;
    s.dsp_engine.update_bass_boost(normalized * 100, false);

    // Push new master level to all sessions following master
    let is_on = s.is_enabled;
    s.session_registry.apply_master_level(normalized, is_on);

    AppAudioState {
        is_enabled: s.is_enabled,
        boost_level: s.boost_level,
        is_earbreak: s.is_earbreak,
        eq: s.eq.clone(),
        compressor: s.compressor.clone(),
        spatial: s.spatial.clone(),
    }
}

#[tauri::command]
pub fn set_earbreak_mode(enabled: bool, state: State<'_, SharedState>) -> AppAudioState {
    let mut s = state.write();
    s.is_earbreak = enabled;
    if enabled {
        s.is_enabled = true;
        s.dsp_engine.update_bass_boost(1500, true);
        // Push max (earbreak = level 10) to all enabled sessions
        s.session_registry.apply_master_level(10, true);
    } else {
        let boost_val = s.boost_level * 100;
        s.dsp_engine.update_bass_boost(boost_val, false);
        // Restore normal master level
        let master = s.boost_level;
        let is_on = s.is_enabled;
        s.session_registry.apply_master_level(master, is_on);
    }

    AppAudioState {
        is_enabled: s.is_enabled,
        boost_level: if enabled { 15 } else { s.boost_level },
        is_earbreak: s.is_earbreak,
        eq: s.eq.clone(),
        compressor: s.compressor.clone(),
        spatial: s.spatial.clone(),
    }
}

#[tauri::command]
pub fn set_eq_band(band_index: usize, gain_db: f32, state: State<'_, SharedState>) -> EqSettings {
    let mut s = state.write();
    if band_index < s.eq.bands.len() {
        s.eq.bands[band_index] = gain_db.clamp(-15.0, 15.0);
        let settings = s.eq.clone();
        s.dsp_engine.update_eq(&settings);
    }
    s.eq.clone()
}

#[tauri::command]
pub fn set_eq_preset(preset_name: String, state: State<'_, SharedState>) -> EqSettings {
    let mut s = state.write();
    let bands = match preset_name.to_lowercase().as_str() {
        "bass head" | "bass_head" => [12.0, 10.0, 7.0, 3.0, 0.0, -1.0, 0.0, 2.0, 4.0, 5.0],
        "club" | "edm"            => [9.0, 8.0, 5.0, 0.0, -2.0, 0.0, 2.0, 4.0, 6.0, 7.0],
        "vocal boost" | "vocal"   => [-3.0, -2.0, 0.0, 2.0, 5.0, 6.0, 5.0, 3.0, 1.0, 0.0],
        "flat" | "reference"      => [0.0; 10],
        "warm punch" | "warm"     => [8.0, 6.0, 4.0, 2.0, 1.0, 0.0, -1.0, 0.0, 1.0, 2.0],
        _                         => [0.0; 10],
    };
    s.eq.bands = bands;
    let settings = s.eq.clone();
    s.dsp_engine.update_eq(&settings);
    s.eq.clone()
}

#[tauri::command]
pub fn set_compressor(settings: CompressorSettings, state: State<'_, SharedState>) -> CompressorSettings {
    let mut s = state.write();
    s.compressor = settings.clone();
    s.compressor.clone()
}

#[tauri::command]
pub fn set_spatial(settings: SpatialSettings, state: State<'_, SharedState>) -> SpatialSettings {
    let mut s = state.write();
    s.spatial = settings.clone();
    s.spatial.clone()
}

#[tauri::command]
pub fn get_active_audio_sessions(state: State<'_, SharedState>) -> Vec<AudioAppSession> {
    let mut s = state.write();
    s.session_registry.enumerate_sessions()
}

#[tauri::command]
pub fn set_app_boost(process_id: u32, enabled: bool, level: Option<u32>, state: State<'_, SharedState>) -> bool {
    let mut s = state.write();
    let master = s.boost_level;
    let norm_level = level.map(|l| if l > 10 { l / 100 } else { l });
    s.session_registry.set_override(process_id, enabled, norm_level, master);
    true
}

#[tauri::command]
pub fn get_realtime_metrics(state: State<'_, SharedState>) -> RealtimeAudioMetrics {
    let s = state.read();
    s.loopback_service.get_metrics()
}
