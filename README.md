<div align="center">

<img src="assets/logo.png" alt="OpenBass logo" width="140" />

# OpenBass

**System-wide bass boost and equalizer for Android and Windows.**

[![Release](https://img.shields.io/github/v/release/OpenWrkz/OpenBass?label=release)](https://github.com/OpenWrkz/OpenBass/releases/latest)
[![Platform](https://img.shields.io/badge/platform-Android%208.0%2B%20%7C%20Windows%2010%2F11-3DDC84)](https://github.com/OpenWrkz/OpenBass)
[![MIT license](https://img.shields.io/badge/license-MIT-f4c430)](LICENSE)

[Releases](https://github.com/OpenWrkz/OpenBass/releases/latest) · [Changelog](CHANGELOG.md) · [Good first issues](https://github.com/OpenWrkz/OpenBass/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22)

<img src="assets/demo.gif" alt="OpenBass on Windows: switching the boost on, raising it to 8, shaping the equalizer, and watching the live meters in dark and light mode." width="820" />

<sub>The real Windows interface, recorded with sample audio levels.</sub>

</div>

OpenBass turns up the low end of everything you play, not just one app.

- **`android/`** is a native Kotlin app that uses Android's own audio effects.
- **`windows/`** is a Tauri, Rust and React app that controls [Equalizer APO](https://sourceforge.net/projects/equalizerapo/), a free, open-source audio engine for Windows.

## Install

### Android

1. Download the latest `OpenBass-*.apk` from [Releases](https://github.com/OpenWrkz/OpenBass/releases/latest).
2. Allow installing from unknown sources if prompted and install the APK.
3. Alternatively, open `android/` in Android Studio (JDK 17+, Android 8.0 / API 26+) and build locally.

### Windows

OpenBass needs Equalizer APO, which does the actual sound processing. Set it up once:

1. Install [Equalizer APO](https://sourceforge.net/projects/equalizerapo/).
2. When it lists your playback devices, tick the speakers and headphones you use.
3. Restart your PC.

Then download and run `OpenBass_*_x64-setup.exe` from [Releases](https://github.com/OpenWrkz/OpenBass/releases/latest). The installer isn't signed, so Windows may show a warning before it opens.

To build it yourself instead, you need Node.js, Rust and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

```sh
git clone https://github.com/OpenWrkz/OpenBass.git
cd OpenBass/windows
npm install
npm run tauri -- dev
```

`npm run tauri -- build` makes an installer.

## What it does

### Android app (`android/`)

- System-wide bass boost through Android's `AudioFX` session APIs.
- Quick Settings tile (`BassTileService`) for toggling boost without opening the app.
- Audio waveform and subwoofer visualizers alongside voice/FX preset modes.
- Notification restore receiver so controls stay accessible across playback sessions.

### Windows app (`windows/`)

- Bass boost from 0 to 10, plus Earbreak for an extra-deep shelf, applied to every app.
- A 10-band equalizer with presets, and a curve that shows the boost and equalizer together.
- Automatic headroom: the overall level drops by as much as the boost adds, so it can't clip.
- Live meters for the sound Windows is playing: spectrum, peak level, bass share and stereo width.
- A test beat, a full-screen speaker, and dark and light themes.

### How the Windows app works

OpenBass writes its filters to `openbass.txt` in Equalizer APO's config folder and adds two lines to the top of your `config.txt`: a comment and an `Include`. Everything already in that file stays as it is. **Setup > Disconnect** removes both.

The boost stays on after you close OpenBass, because Equalizer APO keeps running. Switch it off first, or disconnect before uninstalling.

## Privacy and safety

- **Local-only:** OpenBass does not record audio to disk, stream audio over the network, or collect telemetry.
- **Hearing and speaker safety:** Strong bass at high volume can damage your hearing and your speakers. Start low and raise the volume slowly. On Android, the highest levels and Earbreak also clip and distort on purpose.

## Limitations

- **Windows needs Equalizer APO:** Without it, OpenBass can show the meters but can't change your sound. Apps that use exclusive mode or ASIO bypass Equalizer APO.
- **Android AudioFX support:** Some Android ROMs or Bluetooth codecs bypass or limit global `AudioFX` effects depending on device firmware.
- **No iOS/macOS app yet.**

## Contributing

Bug reports, device compatibility notes, and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

---

Part of [OpenWrkz](https://github.com/OpenWrkz) — open, local-first tools. [MIT license](LICENSE).
