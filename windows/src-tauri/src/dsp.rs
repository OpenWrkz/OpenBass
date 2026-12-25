//! Audio maths with no Windows dependencies, so it can be unit tested anywhere:
//! the filter chain sent to Equalizer APO, its frequency response, and the
//! spectrum analysis behind the live meters.

use serde::{Deserialize, Serialize};
use std::f32::consts::PI;

pub const BANDS: usize = 10;
pub const EQ_FREQUENCIES: [f32; BANDS] = [
    31.25, 62.5, 125.0, 250.0, 500.0, 1000.0, 2000.0, 4000.0, 8000.0, 16000.0,
];
pub const EQ_LIMIT_DB: f32 = 12.0;
pub const MAX_LEVEL: u32 = 10;
pub const SPECTRUM_BANDS: usize = 24;
pub const FFT_SIZE: usize = 4096;

/// Everything the user can change. This is what gets saved and restored.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Settings {
    pub enabled: bool,
    /// Bass boost from 0 (none) to 10.
    pub level: u32,
    /// Extra-deep shelf on top of level 10.
    pub earbreak: bool,
    /// Gain in dB for each entry of `EQ_FREQUENCIES`.
    pub bands: [f32; BANDS],
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            // Never change someone's sound until they switch it on.
            enabled: false,
            level: 5,
            earbreak: false,
            bands: [0.0; BANDS],
        }
    }
}

impl Settings {
    /// Force every value into its legal range, whatever the file or UI sent.
    pub fn sanitized(mut self) -> Self {
        self.level = self.level.min(MAX_LEVEL);
        for gain in &mut self.bands {
            *gain = if gain.is_finite() {
                gain.clamp(-EQ_LIMIT_DB, EQ_LIMIT_DB)
            } else {
                0.0
            };
        }
        self
    }
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum FilterKind {
    LowShelf,
    Peak,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Filter {
    pub kind: FilterKind,
    pub freq: f32,
    pub gain_db: f32,
    pub q: f32,
}

impl Filter {
    /// Gain of this filter in dB at `freq`, from the RBJ biquad formulas.
    pub fn response_db(&self, freq: f32, sample_rate: f32) -> f32 {
        // f64 throughout: at 20 Hz the terms nearly cancel and f32 loses them.
        let pi = std::f64::consts::PI;
        let (fc, q, sr) = (self.freq as f64, self.q as f64, sample_rate as f64);
        let a = 10f64.powf(self.gain_db as f64 / 40.0);
        let (sin_w0, cos_w0) = (2.0 * pi * fc / sr).sin_cos();
        let alpha = sin_w0 / (2.0 * q);

        let (b, d) = match self.kind {
            FilterKind::LowShelf => {
                let k = 2.0 * a.sqrt() * alpha;
                (
                    [
                        a * ((a + 1.0) - (a - 1.0) * cos_w0 + k),
                        2.0 * a * ((a - 1.0) - (a + 1.0) * cos_w0),
                        a * ((a + 1.0) - (a - 1.0) * cos_w0 - k),
                    ],
                    [
                        (a + 1.0) + (a - 1.0) * cos_w0 + k,
                        -2.0 * ((a - 1.0) + (a + 1.0) * cos_w0),
                        (a + 1.0) + (a - 1.0) * cos_w0 - k,
                    ],
                )
            }
            FilterKind::Peak => (
                [1.0 + alpha * a, -2.0 * cos_w0, 1.0 - alpha * a],
                [1.0 + alpha / a, -2.0 * cos_w0, 1.0 - alpha / a],
            ),
        };

        let w = 2.0 * pi * freq as f64 / sr;
        let magnitude = |c: [f64; 3]| {
            let re = c[0] + c[1] * w.cos() + c[2] * (2.0 * w).cos();
            let im = -(c[1] * w.sin() + c[2] * (2.0 * w).sin());
            re.hypot(im)
        };
        (20.0 * (magnitude(b) / magnitude(d)).log10()) as f32
    }
}

/// The filters for the current settings. Empty when there is nothing to do.
pub fn filter_chain(settings: &Settings) -> Vec<Filter> {
    let mut chain = Vec::new();
    if !settings.enabled {
        return chain;
    }

    let (sub, mid) = if settings.earbreak {
        (18.0, 8.0)
    } else {
        let amount = settings.level as f32 / MAX_LEVEL as f32;
        (amount * 12.0, amount * 5.0)
    };
    if sub > 0.0 {
        chain.push(Filter { kind: FilterKind::LowShelf, freq: 70.0, gain_db: sub, q: 0.707 });
        chain.push(Filter { kind: FilterKind::LowShelf, freq: 180.0, gain_db: mid, q: 0.707 });
    }
    for (freq, gain) in EQ_FREQUENCIES.iter().zip(settings.bands) {
        if gain.abs() >= 0.05 {
            chain.push(Filter { kind: FilterKind::Peak, freq: *freq, gain_db: gain, q: 1.41 });
        }
    }
    chain
}

/// Combined gain at a frequency, before the preamp.
pub fn chain_response_db(chain: &[Filter], freq: f32) -> f32 {
    chain.iter().map(|f| f.response_db(freq, 48_000.0)).sum()
}

/// How far to turn everything down first, so the loudest boosted frequency
/// still fits below digital full scale. Always zero or negative.
pub fn preamp_db(chain: &[Filter]) -> f32 {
    if chain.is_empty() {
        return 0.0;
    }
    let steps = 480;
    let peak = (0..=steps)
        .map(|i| 20.0 * 1000f32.powf(i as f32 / steps as f32))
        .map(|freq| chain_response_db(chain, freq))
        .fold(0.0f32, f32::max);
    // Round away from zero so rounding can never eat the headroom.
    -((peak * 10.0).ceil() / 10.0)
}

#[derive(Debug, Clone, Serialize)]
pub struct Metrics {
    /// Loudest sample in the last window, in dBFS (-96 is silence).
    pub peak_dbfs: f32,
    pub rms_dbfs: f32,
    /// Share of the signal's power that sits below 120 Hz, 0 to 1.
    pub bass_share: f32,
    /// 0 to 1, for driving the speaker cone.
    pub bass_level: f32,
    /// Stereo correlation, -1 to 1. `None` while silent.
    pub correlation: Option<f32>,
    /// Log-spaced bands from 20 Hz to 20 kHz, 0 (-72 dB) to 1 (0 dB).
    pub spectrum: [f32; SPECTRUM_BANDS],
    /// False when nothing is playing.
    pub signal: bool,
}

impl Default for Metrics {
    fn default() -> Self {
        Self {
            peak_dbfs: -96.0,
            rms_dbfs: -96.0,
            bass_share: 0.0,
            bass_level: 0.0,
            correlation: None,
            spectrum: [0.0; SPECTRUM_BANDS],
            signal: false,
        }
    }
}

fn to_db(value: f32) -> f32 {
    if value > 1.6e-5 {
        20.0 * value.log10()
    } else {
        -96.0
    }
}

/// In-place radix-2 FFT. `re.len()` must be a power of two.
fn fft(re: &mut [f32], im: &mut [f32]) {
    let n = re.len();
    let mut j = 0;
    for i in 1..n {
        let mut bit = n >> 1;
        while j & bit != 0 {
            j ^= bit;
            bit >>= 1;
        }
        j |= bit;
        if i < j {
            re.swap(i, j);
            im.swap(i, j);
        }
    }
    let mut len = 2;
    while len <= n {
        let half = len / 2;
        for k in 0..half {
            let (s, c) = (-2.0 * PI * k as f32 / len as f32).sin_cos();
            for a in (k..n).step_by(len) {
                let b = a + half;
                let tr = re[b] * c - im[b] * s;
                let ti = re[b] * s + im[b] * c;
                re[b] = re[a] - tr;
                im[b] = im[a] - ti;
                re[a] += tr;
                im[a] += ti;
            }
        }
        len <<= 1;
    }
}

/// Measure one window of real audio. Both slices must be `FFT_SIZE` long.
pub fn analyze(left: &[f32], right: &[f32], sample_rate: f32) -> Metrics {
    debug_assert!(left.len() == FFT_SIZE && right.len() == FFT_SIZE);
    let (mut peak, mut ll, mut rr, mut lr) = (0f32, 0f32, 0f32, 0f32);
    for (&l, &r) in left.iter().zip(right) {
        peak = peak.max(l.abs()).max(r.abs());
        ll += l * l;
        rr += r * r;
        lr += l * r;
    }
    if peak < 1e-4 {
        return Metrics::default();
    }

    let n = FFT_SIZE;
    // Each channel gets its own transform: summing to mono first would make
    // out-of-phase bass vanish from the meters.
    let mut power = vec![0f32; n / 2];
    for channel in [left, right] {
        let mut re: Vec<f32> = channel
            .iter()
            .enumerate()
            .map(|(i, s)| s * (0.5 - 0.5 * (2.0 * PI * i as f32 / n as f32).cos()))
            .collect();
        let mut im = vec![0f32; n];
        fft(&mut re, &mut im);
        for (bin, p) in power.iter_mut().enumerate() {
            // The Hann window halves the amplitude, and half the energy sits in
            // the mirrored bins, so 4/n makes a full-scale sine read 1.0.
            let amp = 4.0 / n as f32;
            *p += (re[bin] * re[bin] + im[bin] * im[bin]) * amp * amp * 0.5;
        }
    }

    let hz = sample_rate / n as f32;
    let mut spectrum = [0f32; SPECTRUM_BANDS];
    for (i, band) in spectrum.iter_mut().enumerate() {
        let edge = |k: usize| 20.0 * 1000f32.powf(k as f32 / SPECTRUM_BANDS as f32);
        let lo = (edge(i) / hz).round().max(1.0) as usize;
        let hi = ((edge(i + 1) / hz).round() as usize).max(lo + 1).min(n / 2);
        let loudest = power.get(lo..hi).unwrap_or(&[]).iter().fold(0f32, |a, &b| a.max(b));
        *band = ((to_db(loudest.sqrt()) + 72.0) / 72.0).clamp(0.0, 1.0);
    }

    let total: f32 = power[1..].iter().sum();
    let bass_end = ((120.0 / hz) as usize).clamp(2, n / 2);
    let bass: f32 = power[1..bass_end].iter().sum();
    // A Hann-windowed tone spreads over bins that add up to 1.5x its power.
    let bass_amplitude = (bass / 1.5).sqrt();

    Metrics {
        peak_dbfs: to_db(peak),
        rms_dbfs: to_db(((ll + rr) / (2 * n) as f32).sqrt()),
        bass_share: if total > 0.0 { (bass / total).clamp(0.0, 1.0) } else { 0.0 },
        bass_level: bass_amplitude.clamp(0.0, 1.0),
        correlation: (ll > 0.0 && rr > 0.0).then(|| (lr / (ll * rr).sqrt()).clamp(-1.0, 1.0)),
        spectrum,
        signal: true,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn on(level: u32) -> Settings {
        Settings { enabled: true, level, ..Default::default() }
    }

    fn tone(freq: f32, amp: f32) -> Vec<f32> {
        (0..FFT_SIZE).map(|i| amp * (2.0 * PI * freq * i as f32 / 48_000.0).sin()).collect()
    }

    #[test]
    fn off_or_zero_changes_nothing() {
        assert!(filter_chain(&Settings::default()).is_empty());
        assert!(filter_chain(&on(0)).is_empty());
        assert_eq!(preamp_db(&[]), 0.0);
    }

    #[test]
    fn boost_lifts_bass_and_leaves_treble_alone() {
        let chain = filter_chain(&on(10));
        assert!(chain_response_db(&chain, 30.0) > 14.0);
        assert!(chain_response_db(&chain, 5000.0).abs() < 0.2);
    }

    #[test]
    fn more_level_means_more_bass() {
        let gains: Vec<f32> =
            (0..=10).map(|l| chain_response_db(&filter_chain(&on(l)), 40.0)).collect();
        assert!(gains.windows(2).all(|w| w[1] > w[0]));
    }

    #[test]
    fn preamp_always_prevents_clipping() {
        let mut cases = vec![on(10), Settings { earbreak: true, ..on(10) }];
        cases.push(Settings { bands: [EQ_LIMIT_DB; BANDS], earbreak: true, ..on(10) });
        cases.push(Settings { bands: [-EQ_LIMIT_DB; BANDS], ..on(3) });
        for settings in cases {
            let chain = filter_chain(&settings);
            let preamp = preamp_db(&chain);
            assert!(preamp <= 0.0);
            for hz in (20..20_000).step_by(7) {
                let total = preamp + chain_response_db(&chain, hz as f32);
                assert!(total <= 0.05, "{total} dB at {hz} Hz for {settings:?}");
            }
        }
    }

    #[test]
    fn bad_values_are_sanitized() {
        let mut bands = [0.0; BANDS];
        bands[0] = f32::NAN;
        bands[1] = 900.0;
        bands[2] = f32::NEG_INFINITY;
        let s = Settings { level: 1500, bands, ..on(1) }.sanitized();
        assert_eq!((s.level, s.bands[0], s.bands[1], s.bands[2]), (10, 0.0, EQ_LIMIT_DB, 0.0));
    }

    #[test]
    fn silence_reads_as_silence() {
        let m = analyze(&[0.0; FFT_SIZE], &[0.0; FFT_SIZE], 48_000.0);
        assert!(!m.signal && m.correlation.is_none());
        assert_eq!(m.spectrum, [0.0; SPECTRUM_BANDS]);
    }

    #[test]
    fn a_tone_lands_in_its_own_band() {
        for (freq, expected) in [(50.0f32, 3usize), (1000.0, 13), (10_000.0, 21)] {
            let t = tone(freq, 0.5);
            let m = analyze(&t, &t, 48_000.0);
            let top = (0..SPECTRUM_BANDS)
                .max_by(|&a, &b| m.spectrum[a].total_cmp(&m.spectrum[b]))
                .unwrap();
            assert_eq!(top, expected, "{freq} Hz");
            assert!((m.peak_dbfs + 6.02).abs() < 0.1);
            assert!((m.rms_dbfs + 9.03).abs() < 0.2);
        }
    }

    #[test]
    fn bass_share_and_correlation() {
        let (bass, treble) = (tone(50.0, 0.5), tone(4000.0, 0.5));
        let inverted: Vec<f32> = bass.iter().map(|s| -s).collect();
        assert!(analyze(&bass, &bass, 48_000.0).bass_share > 0.95);
        assert!((analyze(&bass, &bass, 48_000.0).bass_level - 0.5).abs() < 0.06);
        assert!(analyze(&treble, &treble, 48_000.0).bass_share < 0.05);
        let out_of_phase = analyze(&bass, &inverted, 48_000.0);
        assert!(out_of_phase.correlation.unwrap() < -0.99);
        assert!(out_of_phase.bass_share > 0.95);
    }
}
