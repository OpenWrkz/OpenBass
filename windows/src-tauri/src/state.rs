use crate::audio_sessions::AudioSessionRegistry;
use crate::dsp::{CompressorSettings, DspEngine, EqSettings, RealtimeAudioMetrics, SpatialSettings};
use crate::loopback::SystemAudioDspService;
use parking_lot::RwLock;
use serde::{Deserialize, Serialize};
use std::sync::Arc;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppAudioState {
    pub is_enabled: bool,
    pub boost_level: u32,
    pub is_earbreak: bool,
    pub eq: EqSettings,
    pub compressor: CompressorSettings,
    pub spatial: SpatialSettings,
}

pub struct AppState {
    pub is_enabled: bool,
    pub boost_level: u32,
    pub is_earbreak: bool,
    pub eq: EqSettings,
    pub compressor: CompressorSettings,
    pub spatial: SpatialSettings,
    pub dsp_engine: DspEngine,
    pub session_registry: AudioSessionRegistry,
    pub loopback_service: Arc<SystemAudioDspService>,
    #[allow(dead_code)]
    pub latest_metrics: RealtimeAudioMetrics,
}

impl Default for AppState {
    fn default() -> Self {
        let sample_rate = 48000.0;
        let mut dsp = DspEngine::new(sample_rate);
        dsp.update_bass_boost(600, false);

        Self {
            is_enabled: true,
            boost_level: 6,
            is_earbreak: false,
            eq: EqSettings::default(),
            compressor: CompressorSettings::default(),
            spatial: SpatialSettings::default(),
            dsp_engine: dsp,
            session_registry: AudioSessionRegistry::new(),
            loopback_service: Arc::new(SystemAudioDspService::new()),
            latest_metrics: RealtimeAudioMetrics {
                rms_level: 0.0,
                peak_dbfs: -96.0,
                is_clipping: false,
                spectrum: [0.0; 16],
                bass_energy: 0.0,
                is_earbreak: false,
            },
        }
    }
}

pub type SharedState = Arc<RwLock<AppState>>;
