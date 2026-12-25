//! Listens to what Windows is playing (WASAPI loopback) to drive the meters.
//! Read-only: it never records to disk and never changes the audio.

use crate::dsp::{Metrics, FFT_SIZE};
use parking_lot::RwLock;
use std::sync::Arc;

pub type SharedMetrics = Arc<RwLock<Metrics>>;

#[cfg(not(windows))]
pub fn start(_metrics: SharedMetrics) {}

#[cfg(windows)]
pub fn start(metrics: SharedMetrics) {
    use std::time::Duration;
    use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};

    std::thread::Builder::new()
        .name("openbass-meter".into())
        .spawn(move || {
            let _ = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
            loop {
                // Returns when the output device changes or disappears.
                if let Err(e) = unsafe { win::capture(&metrics) } {
                    eprintln!("[OpenBass] audio meter restarting: {e}");
                }
                *metrics.write() = Metrics::default();
                std::thread::sleep(Duration::from_millis(1000));
            }
        })
        .ok();
}

/// Keeps the most recent `FFT_SIZE` frames.
#[cfg_attr(not(windows), allow(dead_code))]
struct Window {
    left: Vec<f32>,
    right: Vec<f32>,
}

#[cfg_attr(not(windows), allow(dead_code))]
impl Window {
    fn new() -> Self {
        Self { left: vec![0.0; FFT_SIZE], right: vec![0.0; FFT_SIZE] }
    }

    fn push(&mut self, frames: impl Iterator<Item = (f32, f32)>) {
        for (l, r) in frames {
            self.left.push(l);
            self.right.push(r);
        }
        for channel in [&mut self.left, &mut self.right] {
            let extra = channel.len().saturating_sub(FFT_SIZE);
            channel.drain(..extra);
        }
    }
}

#[cfg(windows)]
mod win {
    use super::*;
    use crate::dsp::analyze;
    use std::time::{Duration, Instant};
    use windows::core::{Result, PWSTR};
    use windows::Win32::Media::Audio::*;
    use windows::Win32::System::Com::*;

    const PUBLISH_EVERY: Duration = Duration::from_millis(30);

    struct ComMemory(*const core::ffi::c_void);
    impl Drop for ComMemory {
        fn drop(&mut self) {
            unsafe { CoTaskMemFree(Some(self.0)) }
        }
    }

    unsafe fn default_device(enumerator: &IMMDeviceEnumerator) -> Result<(IMMDevice, String)> {
        let device = enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia)?;
        let id: PWSTR = device.GetId()?;
        let _free = ComMemory(id.0 as _);
        let text = id.to_string().unwrap_or_default();
        Ok((device, text))
    }

    /// Runs until the default output device changes (`Ok`) or fails (`Err`).
    pub unsafe fn capture(metrics: &SharedMetrics) -> Result<()> {
        let enumerator: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
        let (device, device_id) = default_device(&enumerator)?;
        let client: IAudioClient = device.Activate(CLSCTX_ALL, None)?;

        let format = client.GetMixFormat()?;
        let _free = ComMemory(format as _);
        let sample_rate = (*format).nSamplesPerSec as f32;
        let channels = ((*format).nChannels as usize).max(1);
        let bits = (*format).wBitsPerSample;

        client.Initialize(
            AUDCLNT_SHAREMODE_SHARED,
            AUDCLNT_STREAMFLAGS_LOOPBACK,
            1_000_000, // 100 ms
            0,
            format,
            None,
        )?;
        let capture: IAudioCaptureClient = client.GetService()?;
        client.Start()?;

        let mut window = Window::new();
        let mut last_packet: Option<Instant> = None;
        let mut last_publish = Instant::now();
        let mut last_device_check = Instant::now();

        loop {
            while capture.GetNextPacketSize()? > 0 {
                let mut data = std::ptr::null_mut();
                let (mut frames, mut flags) = (0u32, 0u32);
                capture.GetBuffer(&mut data, &mut frames, &mut flags, None, None)?;
                let count = frames as usize;
                let silent = flags & AUDCLNT_BUFFERFLAGS_SILENT.0 as u32 != 0 || data.is_null();
                let second = channels.min(2) - 1;
                if silent {
                    window.push(std::iter::repeat((0.0, 0.0)).take(count));
                } else if bits == 32 {
                    let s = std::slice::from_raw_parts(data as *const f32, count * channels);
                    window.push(s.chunks_exact(channels).map(|c| (c[0], c[second])));
                } else if bits == 16 {
                    let s = std::slice::from_raw_parts(data as *const i16, count * channels);
                    let f = |v: i16| v as f32 / 32768.0;
                    window.push(s.chunks_exact(channels).map(|c| (f(c[0]), f(c[second]))));
                }
                capture.ReleaseBuffer(frames)?;
                last_packet = Some(Instant::now());
            }

            if last_publish.elapsed() >= PUBLISH_EVERY {
                last_publish = Instant::now();
                // Loopback sends nothing at all once playback stops.
                let playing = last_packet.is_some_and(|t| t.elapsed() < Duration::from_millis(200));
                *metrics.write() = if playing {
                    analyze(&window.left, &window.right, sample_rate)
                } else {
                    Metrics::default()
                };
            }
            if last_device_check.elapsed() > Duration::from_secs(2) {
                last_device_check = Instant::now();
                if default_device(&enumerator)?.1 != device_id {
                    let _ = client.Stop();
                    return Ok(());
                }
            }
            std::thread::sleep(Duration::from_millis(8));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn window_keeps_the_newest_frames() {
        let mut w = Window::new();
        w.push((0..FFT_SIZE + 10).map(|i| (i as f32, -(i as f32))));
        assert_eq!(w.left.len(), FFT_SIZE);
        assert_eq!((w.left[0], w.right[0]), (10.0, -10.0));
        assert_eq!(*w.left.last().unwrap(), (FFT_SIZE + 9) as f32);
    }
}
