<div align="center">

<img src="assets/OpenBass%20Logo.png" alt="OpenBass logo" width="140" />

# OpenBass

**System-wide bass boost for Android, plus a WASAPI audio telemetry companion for Windows.**

[![Release](https://img.shields.io/github/v/release/OpenWrkz/OpenBass?label=release)](https://github.com/OpenWrkz/OpenBass/releases/latest)
[![Platform](https://img.shields.io/badge/platform-Android%208.0%2B%20%7C%20Windows%2010%2F11-3DDC84)](https://github.com/OpenWrkz/OpenBass)
[![MIT license](https://img.shields.io/badge/license-MIT-f4c430)](LICENSE)

[Releases](https://github.com/OpenWrkz/OpenBass/releases/latest) · [Changelog](CHANGELOG.md) · [Good first issues](https://github.com/OpenWrkz/OpenBass/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22)

</div>

OpenBass is an open-source audio project in two parts:

- **`android/`** — a native Kotlin Android app that uses the Android `AudioFX` HAL to apply system-wide low-end bass boost and voice/sound presets across media apps.
- **`windows/`** — a Tauri v2 + Rust + React desktop companion that reads live WASAPI loopback audio for a 16-band spectrum analyzer, peak dBFS meter, subwoofer visualizer, and per-application WASAPI session volume control.

## Install

### Android

1. Download the latest `OpenBass-*.apk` from [Releases](https://github.com/OpenWrkz/OpenBass/releases/latest).
2. Allow installing from unknown sources if prompted and install the APK.
3. Alternatively, open `android/` in Android Studio (JDK 17+, Android 8.0 / API 26+) and build locally.

### Windows companion

Prerequisites: Node.js, Rust (`rustup` + `cargo`), and [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

```sh
git clone https://github.com/OpenWrkz/OpenBass.git
cd OpenBass/windows
npm install
npm run tauri -- dev
```

To run only the React frontend:

```sh
npm run build
```

## What it does

### Android app (`android/`)

- System-wide bass boost through Android's `AudioFX` session APIs.
- Quick Settings tile (`BassTileService`) for toggling boost without opening the app.
- Audio waveform and subwoofer visualizers alongside voice/FX preset modes.
- Notification restore receiver so controls stay accessible across playback sessions.

### Windows companion (`windows/`)

- Read-only WASAPI loopback capture producing live RMS, peak dBFS, clipping flags, bass energy, and a 16-band spectrum.
- Interactive subwoofer visualizer and fullscreen immersive view.
- Per-application audio session listing and volume control through Windows Core Audio (`IAudioSessionManager2`).
- Local EQ/DSP UI controls and presets built in React/TypeScript.

## Privacy and safety

- **Local-only:** OpenBass does not record audio to disk, stream audio over the network, or collect telemetry.
- **Hearing and speaker safety:** High bass boost and overdrive levels can clip or distort audio, especially at high system volumes. Start at low levels and protect your hearing and headphones.

## Limitations

- **Windows audio modification:** `windows/src-tauri/src/loopback.rs` currently runs read-only WASAPI loopback capture for telemetry and visualization alongside per-app session volume control. It does not yet install a Windows APO (Audio Processing Object) driver to modify outbound system audio.
- **Android AudioFX support:** Some Android ROMs or Bluetooth codecs bypass or limit global `AudioFX` effects depending on device firmware.
- **No iOS/macOS app yet.**

## Contributing

Bug reports, device compatibility notes, and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

---

Part of [OpenWrkz](https://github.com/OpenWrkz) — open, local-first tools. [MIT license](LICENSE).
