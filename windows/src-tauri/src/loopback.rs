#[cfg(windows)]
use windows::Win32::Media::Audio::*;
#[cfg(windows)]
use windows::Win32::System::Com::*;

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use parking_lot::RwLock;

use crate::dsp::{DspEngine, RealtimeAudioMetrics};

pub struct SystemAudioDspService {
    pub is_running: Arc<AtomicBool>,
    pub metrics: Arc<RwLock<RealtimeAudioMetrics>>,
}

impl SystemAudioDspService {
    pub fn new() -> Self {
        Self {
            is_running: Arc::new(AtomicBool::new(false)),
            metrics: Arc::new(RwLock::new(RealtimeAudioMetrics {
                rms_level: 0.0,
                peak_dbfs: -96.0,
                is_clipping: false,
                spectrum: [0.0; 16],
                bass_energy: 0.0,
                is_earbreak: false,
            })),
        }
    }

    pub fn get_metrics(&self) -> RealtimeAudioMetrics {
        self.metrics.read().clone()
    }

    #[cfg(windows)]
    pub fn start_loopback_engine(
        &self,
        shared_state: crate::state::SharedState,
    ) {
        if self.is_running.swap(true, Ordering::SeqCst) {
            return; // Already running
        }

        let is_running = self.is_running.clone();
        let metrics_store = self.metrics.clone();

        std::thread::Builder::new()
            .name("openbass-audio-loopback".to_string())
            .spawn(move || {
                unsafe {
                    let _ = CoInitializeEx(None, COINIT_MULTITHREADED);

                    while is_running.load(Ordering::Relaxed) {
                        if let Err(e) = Self::run_capture_loop(&is_running, &metrics_store, &shared_state) {
                            eprintln!("[OpenBass DSP Engine] Loopback Error: {:?}", e);
                            std::thread::sleep(std::time::Duration::from_millis(1000));
                        }
                    }
                }
            })
            .ok();
    }

    #[cfg(windows)]
    unsafe fn run_capture_loop(
        is_running: &AtomicBool,
        metrics_store: &Arc<RwLock<RealtimeAudioMetrics>>,
        shared_state: &crate::state::SharedState,
    ) -> windows::core::Result<()> {
        let enumerator: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
        let device: IMMDevice = enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia)?;
        let capture_client_holder: IAudioClient = device.Activate(CLSCTX_ALL, None)?;

        // Query mix format
        let pwfx = capture_client_holder.GetMixFormat()?;
        let sample_rate = (*pwfx).nSamplesPerSec as f32;
        let channels = (*pwfx).nChannels as usize;
        let bits_per_sample = (*pwfx).wBitsPerSample;

        // Initialize capture client in loopback mode (pure read-only telemetry and analysis, NO feedback injection!)
        let hns_requested_duration = 200_000;
        capture_client_holder.Initialize(
            AUDCLNT_SHAREMODE_SHARED,
            AUDCLNT_STREAMFLAGS_LOOPBACK,
            hns_requested_duration,
            0,
            pwfx,
            None,
        )?;

        let capture_service: IAudioCaptureClient = capture_client_holder.GetService()?;

        // Start capture stream ONLY
        capture_client_holder.Start()?;

        let mut dsp = DspEngine::new(sample_rate);
        let mut left_buf = Vec::<f32>::with_capacity(4096);
        let mut right_buf = Vec::<f32>::with_capacity(4096);

        let mut left_boost_out = Vec::<f32>::with_capacity(4096);
        let mut right_boost_out = Vec::<f32>::with_capacity(4096);

        while is_running.load(Ordering::Relaxed) {
            let packet_length = match capture_service.GetNextPacketSize() {
                Ok(len) => len,
                Err(_) => {
                    std::thread::sleep(std::time::Duration::from_millis(5));
                    continue;
                }
            };

            if packet_length == 0 {
                std::thread::sleep(std::time::Duration::from_millis(5));
                continue;
            }

            let mut p_data = std::ptr::null_mut();
            let mut num_frames_read = 0u32;
            let mut flags = 0u32;

            if capture_service.GetBuffer(
                &mut p_data,
                &mut num_frames_read,
                &mut flags,
                None,
                None,
            ).is_ok() && num_frames_read > 0 {
                let frames = num_frames_read as usize;
                left_buf.clear();
                right_buf.clear();

                if (flags & AUDCLNT_BUFFERFLAGS_SILENT.0 as u32) != 0 || p_data.is_null() {
                    left_buf.resize(frames, 0.0);
                    right_buf.resize(frames, 0.0);
                } else if bits_per_sample == 32 {
                    // Float32 samples
                    let slice = std::slice::from_raw_parts(p_data as *const f32, frames * channels);
                    for i in 0..frames {
                        let l = slice[i * channels];
                        let r = if channels > 1 { slice[i * channels + 1] } else { l };
                        left_buf.push(l);
                        right_buf.push(r);
                    }
                } else if bits_per_sample == 16 {
                    // Int16 PCM samples
                    let slice = std::slice::from_raw_parts(p_data as *const i16, frames * channels);
                    for i in 0..frames {
                        let l = slice[i * channels] as f32 / 32768.0;
                        let r = if channels > 1 { slice[i * channels + 1] as f32 / 32768.0 } else { l };
                        left_buf.push(l);
                        right_buf.push(r);
                    }
                } else {
                    left_buf.resize(frames, 0.0);
                    right_buf.resize(frames, 0.0);
                }

                let _ = capture_service.ReleaseBuffer(num_frames_read);

                // Read current state from shared state
                let state_guard = shared_state.read();
                let is_enabled = state_guard.is_enabled;
                let boost_level = state_guard.boost_level;
                let is_earbreak = state_guard.is_earbreak;
                let eq = state_guard.eq.clone();
                let comp = state_guard.compressor.clone();
                let spatial = state_guard.spatial.clone();
                drop(state_guard);

                // Update DSP settings
                dsp.update_bass_boost(boost_level * 100, is_earbreak);
                dsp.update_eq(&eq);

                left_boost_out.clear();
                right_boost_out.clear();
                left_boost_out.extend_from_slice(&left_buf);
                right_boost_out.extend_from_slice(&right_buf);

                // Process through full DSP for safe analysis and telemetry
                let metrics = dsp.process_stereo(
                    &mut left_boost_out,
                    &mut right_boost_out,
                    if is_enabled { boost_level * 100 } else { 0 },
                    is_enabled && is_earbreak,
                    &spatial,
                    &comp,
                );

                *metrics_store.write() = metrics;
            }
        }

        let _ = capture_client_holder.Stop();
        Ok(())
    }
}
