# Contributing to OpenBass

Thanks for contributing to OpenBass.

## Where to start

1. Check [open issues](https://github.com/OpenWrkz/OpenBass/issues) before starting a larger change.
2. For Android bugs, include device model, Android version, and output device (speaker, wired, Bluetooth).
3. Fork the repo and open a branch from `main`.

## Development setup

### Android (`android/`)

- Android Studio (JDK 17+)
- Android device or emulator running Android 8.0+ (API 26+)

### Windows (`windows/`)

- Node.js 18+ and Rust (`rustup` + `cargo`)
- Build checks:
  - `npm run build` in `windows/`
  - `cargo test` in `windows/src-tauri/`. The audio maths and config handling are tested on any OS.

## Pull requests

1. Do not commit APKs, keystores, `local.properties`, logs, or build outputs.
2. Keep changes scoped and fill out the pull request template.
