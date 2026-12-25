# Changelog

All notable changes to OpenBass are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.3.0] - 2026-12-25

### Added
- Windows: bass boost and the 10-band equalizer now change the sound of every app, through Equalizer APO.
- Windows: automatic headroom so a boost can't clip, a combined response curve, a guided setup page, a test beat, and a light theme.
- Windows: settings are saved and restored. Tests cover the filters, the meters and config file handling.

### Changed
- Windows: new interface in the shared OpenWrkz style. Fonts are bundled, so it looks the same offline.
- Windows: the spectrum, bass share and stereo readings are measured from the audio with an FFT.
- Android: colours match the desktop app, and the safety text is shorter.

### Removed
- Windows: the compressor, stereo widener and per-app boost. They never affected the PC's sound.

### Fixed
- Windows: the Analytics page no longer shows invented readings when nothing is playing.
- Windows: the meters follow you when you switch speakers or headphones.
- The logo in the README points to a file that exists.

### Added
- Restructured the repository into `android/` and `windows/`.
- Added the Windows Tauri v2 + Rust + React companion app with read-only WASAPI loopback audio telemetry, subwoofer visualizer, and per-app session controls.

### Documentation
- Rewrote `README.md` to accurately distinguish Android AudioFX and Windows WASAPI telemetry capabilities.
- Added repository hygiene files (`SECURITY.md`, `CODE_OF_CONDUCT.md`, `CHANGELOG.md`, and issue/PR templates).
