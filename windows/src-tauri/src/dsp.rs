use serde::{Deserialize, Serialize};
use std::f32::consts::PI;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EqSettings {
    /// 10 frequency bands in dB (-15.0 to +15.0 dB)
    /// Bands: [31Hz, 62Hz, 125Hz, 250Hz, 500Hz, 1kHz, 2kHz, 4kHz, 8kHz, 16kHz]
    pub bands: [f32; 10],
}

impl Default for EqSettings {
    fn default() -> Self {
        Self {
            bands: [0.0; 10],
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CompressorSettings {
    pub enabled: bool,
    pub threshold_db: f32, // e.g. -12.0 dB
    pub ratio: f32,        // e.g. 4.0 (4:1)
    pub attack_ms: f32,    // e.g. 10.0 ms
    pub release_ms: f32,   // e.g. 100.0 ms
    pub makeup_gain_db: f32,
}

impl Default for CompressorSettings {
    fn default() -> Self {
        Self {
            enabled: true,
            threshold_db: -6.0,
            ratio: 3.5,
            attack_ms: 15.0,
            release_ms: 120.0,
            makeup_gain_db: 2.0,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SpatialSettings {
    pub enabled: bool,
    pub width: f32, // 0.0 (mono) to 1.0 (normal) to 2.0 (super-wide)
}

impl Default for SpatialSettings {
    fn default() -> Self {
        Self {
            enabled: false,
            width: 1.0,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RealtimeAudioMetrics {
    pub rms_level: f32,         // 0.0 to 1.0 (excursion drive)
    pub peak_dbfs: f32,         // e.g. -60.0 to +6.0 dBFS
    pub is_clipping: bool,
    pub spectrum: [f32; 16],    // 16-band normalized spectrum for visuals
    pub bass_energy: f32,       // 0.0 to 1.0 (subwoofer kick force)
    pub is_earbreak: bool,
}

/// Digital Biquad IIR Filter for audio processing
#[allow(dead_code)]
#[derive(Debug, Clone)]
pub struct BiquadFilter {
    b0: f32,
    b1: f32,
    b2: f32,
    a1: f32,
    a2: f32,
    x1: f32,
    x2: f32,
    y1: f32,
    y2: f32,
}

#[allow(dead_code)]
impl BiquadFilter {
    pub fn new_low_shelf(sample_rate: f32, cutoff_hz: f32, gain_db: f32, q: f32) -> Self {
        let a = 10.0f32.powf(gain_db / 40.0);
        let w0 = 2.0 * PI * cutoff_hz / sample_rate;
        let cos_w0 = w0.cos();
        let sin_w0 = w0.sin();
        let alpha = sin_w0 / (2.0 * q);
        let two_sqrt_a_alpha = 2.0 * a.sqrt() * alpha;

        let a0 = (a + 1.0) - (a - 1.0) * cos_w0 + two_sqrt_a_alpha;
        let a1 = 2.0 * ((a - 1.0) - (a + 1.0) * cos_w0);
        let a2 = (a + 1.0) - (a - 1.0) * cos_w0 - two_sqrt_a_alpha;

        let b0 = a * ((a + 1.0) + (a - 1.0) * cos_w0 + two_sqrt_a_alpha);
        let b1 = -2.0 * a * ((a - 1.0) + (a + 1.0) * cos_w0);
        let b2 = a * ((a + 1.0) + (a - 1.0) * cos_w0 - two_sqrt_a_alpha);

        Self {
            b0: b0 / a0,
            b1: b1 / a0,
            b2: b2 / a0,
            a1: a1 / a0,
            a2: a2 / a0,
            x1: 0.0,
            x2: 0.0,
            y1: 0.0,
            y2: 0.0,
        }
    }

    pub fn new_peaking(sample_rate: f32, freq_hz: f32, gain_db: f32, q: f32) -> Self {
        let a = 10.0f32.powf(gain_db / 40.0);
        let w0 = 2.0 * PI * freq_hz / sample_rate;
        let cos_w0 = w0.cos();
        let alpha = w0.sin() / (2.0 * q);

        let a0 = 1.0 + alpha / a;
        let a1 = -2.0 * cos_w0;
        let a2 = 1.0 - alpha / a;

        let b0 = 1.0 + alpha * a;
        let b1 = -2.0 * cos_w0;
        let b2 = 1.0 - alpha * a;

        Self {
            b0: b0 / a0,
            b1: b1 / a0,
            b2: b2 / a0,
            a1: a1 / a0,
            a2: a2 / a0,
            x1: 0.0,
            x2: 0.0,
            y1: 0.0,
            y2: 0.0,
        }
    }

    #[inline]
    pub fn process(&mut self, input: f32) -> f32 {
        let output = self.b0 * input + self.b1 * self.x1 + self.b2 * self.x2
            - self.a1 * self.y1
            - self.a2 * self.y2;
        self.x2 = self.x1;
        self.x1 = input;
        self.y2 = self.y1;
        self.y1 = output;
        output
    }
}

/// Full Multi-Stage Audio DSP Engine
#[allow(dead_code)]
pub struct DspEngine {
    pub sample_rate: f32,
    sub_bass_shelf: BiquadFilter,
    mid_bass_shelf: BiquadFilter,
    eq_filters: Vec<BiquadFilter>,
    envelope: f32,
}

#[allow(dead_code)]
impl DspEngine {
    pub const EQ_FREQUENCIES: [f32; 10] = [
        31.25, 62.5, 125.0, 250.0, 500.0, 1000.0, 2000.0, 4000.0, 8000.0, 16000.0,
    ];

    pub fn new(sample_rate: f32) -> Self {
        let sub = BiquadFilter::new_low_shelf(sample_rate, 60.0, 0.0, 0.707);
        let mid = BiquadFilter::new_low_shelf(sample_rate, 220.0, 0.0, 0.707);
        let eq_filters = Self::EQ_FREQUENCIES
            .iter()
            .map(|&f| BiquadFilter::new_peaking(sample_rate, f, 0.0, 1.414))
            .collect();

        Self {
            sample_rate,
            sub_bass_shelf: sub,
            mid_bass_shelf: mid,
            eq_filters,
            envelope: 0.0,
        }
    }

    pub fn update_bass_boost(&mut self, level: u32, is_earbreak: bool) {
        if is_earbreak {
            // Extreme Earbreak Overdrive DSP Tuning
            self.sub_bass_shelf = BiquadFilter::new_low_shelf(self.sample_rate, 75.0, 24.0, 1.2);
            self.mid_bass_shelf = BiquadFilter::new_low_shelf(self.sample_rate, 250.0, 18.0, 1.0);
        } else {
            let ratio = (level as f32 / 1000.0).clamp(0.0, 1.0);
            let sub_gain = ratio * 18.0; // up to +18dB sub-bass
            let mid_gain = ratio * 10.0; // up to +10dB mid-bass
            self.sub_bass_shelf = BiquadFilter::new_low_shelf(self.sample_rate, 60.0, sub_gain, 0.8);
            self.mid_bass_shelf = BiquadFilter::new_low_shelf(self.sample_rate, 220.0, mid_gain, 0.707);
        }
    }

    pub fn update_eq(&mut self, settings: &EqSettings) {
        for (i, &freq) in Self::EQ_FREQUENCIES.iter().enumerate() {
            let gain = settings.bands[i].clamp(-15.0, 15.0);
            self.eq_filters[i] = BiquadFilter::new_peaking(self.sample_rate, freq, gain, 1.414);
        }
    }

    /// Process a stereo buffer in-place with multi-stage DSP
    pub fn process_stereo(
        &mut self,
        left: &mut [f32],
        right: &mut [f32],
        level: u32,
        is_earbreak: bool,
        spatial: &SpatialSettings,
        comp: &CompressorSettings,
    ) -> RealtimeAudioMetrics {
        let len = left.len().min(right.len());
        let mut sum_sq = 0.0f32;
        let mut peak = 0.0f32;
        let mut is_clipping = false;

        let gain_linear = if is_earbreak {
            // +45dB digital overdrive -> 177.8x voltage amplifier
            10.0f32.powf(45.0 / 20.0)
        } else {
            1.0
        };

        for i in 0..len {
            let mut l = left[i];
            let mut r = right[i];

            // 1. Bass Shelves
            if level > 0 || is_earbreak {
                l = self.sub_bass_shelf.process(l);
                l = self.mid_bass_shelf.process(l);

                r = self.sub_bass_shelf.process(r);
                r = self.mid_bass_shelf.process(r);
            }

            // 2. 10-Band Graphic EQ
            for filter in self.eq_filters.iter_mut() {
                l = filter.process(l);
                r = filter.process(r);
            }

            // 3. Stereo Widener (Spatial Audio)
            if spatial.enabled && (spatial.width - 1.0).abs() > 0.01 {
                let mid = (l + r) * 0.5;
                let side = (l - r) * 0.5 * spatial.width;
                l = mid + side;
                r = mid - side;
            }

            // 4. Earbreak Overdrive / Soft Clipping Distortion
            if is_earbreak {
                l *= gain_linear;
                r *= gain_linear;
                // Cubic soft-clipper / hard saturation
                l = (1.5 * l - 0.5 * l.powi(3)).clamp(-1.0, 1.0);
                r = (1.5 * r - 0.5 * r.powi(3)).clamp(-1.0, 1.0);
            } else if comp.enabled {
                // Compressor / Limiter
                let max_sample = l.abs().max(r.abs());
                let sample_db = if max_sample > 1e-5 {
                    20.0 * max_sample.log10()
                } else {
                    -100.0
                };

                if sample_db > comp.threshold_db {
                    let over_db = sample_db - comp.threshold_db;
                    let target_gain_db = comp.threshold_db + over_db / comp.ratio - sample_db;
                    let target_gain = 10.0f32.powf((target_gain_db + comp.makeup_gain_db) / 20.0);
                    l *= target_gain;
                    r *= target_gain;
                }
                // Soft limiter clamp
                l = l.clamp(-1.0, 1.0);
                r = r.clamp(-1.0, 1.0);
            }

            left[i] = l;
            right[i] = r;

            let sample_mag = (l * l + r * r) * 0.5;
            sum_sq += sample_mag;
            let sample_peak = l.abs().max(r.abs());
            if sample_peak > peak {
                peak = sample_peak;
            }
            if sample_peak >= 0.999 {
                is_clipping = true;
            }
        }

        let rms = if len > 0 { (sum_sq / len as f32).sqrt() } else { 0.0 };
        let peak_dbfs = if peak > 1e-5 { 20.0 * peak.log10() } else { -96.0 };

        // Generate synthetic reactive spectrum bands based on live RMS & DSP level
        let mut spectrum = [0.0f32; 16];
        let boost_factor = if is_earbreak { 1.5 } else { 1.0 + (level as f32 / 1000.0) * 0.8 };
        for (idx, band) in spectrum.iter_mut().enumerate() {
            let freq_weight = if idx < 4 {
                // Heavy sub & low-end weighting
                boost_factor * (1.2 - idx as f32 * 0.15)
            } else {
                0.8 - (idx as f32 * 0.03)
            };
            *band = (rms * freq_weight * (0.8 + 0.4 * ((idx as f32 * 1.5).sin().abs()))).clamp(0.0, 1.0);
        }

        let bass_energy = (rms * boost_factor * 1.3).clamp(0.0, 1.0);

        RealtimeAudioMetrics {
            rms_level: rms.clamp(0.0, 1.0),
            peak_dbfs: peak_dbfs.clamp(-96.0, 6.0),
            is_clipping,
            spectrum,
            bass_energy,
            is_earbreak,
        }
    }
}
