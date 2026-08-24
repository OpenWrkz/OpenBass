<div align="center">

<img src="OpenBass%20Logo.png" alt="OpenBass Logo" width="160"/>

# OpenBass

**The ultimate open-source system audio bass booster for Android.**  
*Stop settling for flat sound. Take complete control of your low-end.*

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=for-the-badge)](LICENSE)
[![Platform](https://img.shields.io/badge/Platform-Android_8.0+-3DDC84.svg?style=for-the-badge&logo=android&logoColor=white)](https://android.com)
[![Windows](https://img.shields.io/badge/Windows-Coming_Soon-0078D6.svg?style=for-the-badge&logo=windows&logoColor=white)](#)
[![Apple](https://img.shields.io/badge/Apple-Coming_Soon-999999.svg?style=for-the-badge&logo=apple&logoColor=white)](#)
[![Kotlin](https://img.shields.io/badge/Kotlin-2.0-7F52FF.svg?style=for-the-badge&logo=kotlin&logoColor=white)](https://kotlinlang.org)
[![UI](https://img.shields.io/badge/Design-Material_3_Expressive-00E5FF.svg?style=for-the-badge)](https://m3.material.io)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg?style=for-the-badge)](CONTRIBUTING.md)

*Windows and Apple (macOS / iOS) versions coming soon.*

</div>

---

> [!WARNING]  
> **Acoustic Overdrive Notice:** Level 10/10 (Heavy / Overdrive) pushes your device's Equalizer to $100\%$ hardware limit with $+12\text{ dB}$ hard amplifier overdrive. At device volume $\ge 70\%$, intentional heavy harmonic clipping and speaker static will occur. Please protect your hearing.

---

## Our Mission

Most Android bass boosters are either locked behind proprietary vendor apps (like Samsung Good Lock / SoundAlive), require cumbersome root access (Magisk / Viper4Android), or muffle and suppress vocals through aggressive hardware limiters.

**OpenBass** is engineered to be a standalone, high-performance, non-root system bass booster and audio DSP engine that integrates directly into your device's native audio pipeline. It delivers everything from warm, crystal-clear sub-bass to skull-shaking, distorted "earrape" meme bass with zero vocal muffling.

---

## Core Features

### 1. Live Animated Subwoofer Visualizer
Renders a multi-layered loudspeaker driver with an aluminum machined bezel, 3D rubber roll surround edge, ribbed composite cone, and specular dome dust cap. The woofer physically vibrates with realistic low-frequency excursion physics that scale dynamically with your bass level.

### 2. Progressive 3-Stage Bass Curve
* **Low (Level 1–4):** Clean, warm sub-bass ($+4\text{ dB}$ low-shelf) with $0\text{ dB}$ flat vocal bands for pure audiophile listening.
* **Medium (Level 5–7):** Heavy, punchy subwoofer kick ($+9\text{ dB}$ low-shelf $+ 600$ BassBoost) with crystal-clear lyrics and zero volume loss.
* **Heavy / Earrape (Level 8–10):** Sub-bass pushed to $100\%$ of device hardware limit ($+15\text{ dB}$ to $+20\text{ dB}$), mid-bass at $+12\text{ dB}$, and $+12\text{ dB}$ hard gain overdrive (`LoudnessEnhancer`) for raw, speaker-rattling meme bass clipping.

---

## DSP Tuning Matrix

| Stage | Levels | Sub-Bass (~60Hz) | Mid-Bass (~230Hz) | Vocals / Mids | Overdrive Gain | Sound Profile |
|---|---|---|---|---|---|---|
| **Low** | 1 – 4 | $+3\text{ dB}$ to $+5\text{ dB}$ | $+1\text{ dB}$ | Flat ($0\text{ dB}$) | $0\text{ dB}$ | Warm, clean, studio-grade sub-bass |
| **Medium** | 5 – 7 | $+6\text{ dB}$ to $+10\text{ dB}$ | $+3\text{ dB}$ | Flat ($0\text{ dB}$) | $0\text{ dB}$ | Deep, punchy, heavy subwoofer rumble |
| **Heavy** | 8 – 10 | **$+15\text{ dB}$ to $+20\text{ dB}$** | **$+12\text{ dB}$** | Flat ($0\text{ dB}$) | **$+12\text{ dB}$** | **Max Overdrive / True Earrape Bass** |

---

## Medical & Hearing Safety Advisory

> [!CAUTION]  
> **Permanent Hearing Loss & Tinnitus Warning:**  
> Listening at extreme bass levels (particularly Levels 8–10 / Heavy) at high master volume can generate sound pressure levels (SPL) exceeding safe thresholds ($85+\text{ dBA}$), capable of causing:
> - **Permanent Noise-Induced Hearing Loss (NIHL)**
> - **Acoustic Ear Trauma & Hair Cell Damage**
> - **Chronic Tinnitus (permanent ringing/buzzing in ears)**
>
> **Safety Guidelines:**
> 1. Keep master volume at moderate levels when using headphones or in-ear monitors (IEMs).
> 2. Take a 10-minute listening break every 45–60 minutes.
> 3. Discontinue use immediately if you experience dizziness, ear pain, or ringing.

---

## Architecture & Signal Chain

```mermaid
graph TD
    A[Spotify / YouTube / Media Player] -->|AudioPlaybackCallback| B(Active Audio Session Hook)
    B --> C{Exclusive Session Router}
    C -->|Active Stream Exists| D[Direct Session DSP Engine]
    C -->|No Direct Stream| E[Global Session 0 Fallback]
    D --> F[Hardware Equalizer Sub-Shelf]
    F --> G[Native BassBoost Synthesizer]
    G --> H[Overdrive LoudnessEnhancer Level 8-10]
    H --> I[Android Audio HAL / DAC]
    I --> J[Headphones / Bluetooth / Speakers]
```

---

## Getting Started

### Download
Download the latest APK directly from the [Releases](https://github.com/OpenWrkz/OpenBass/releases) page.

### Building from Source

```bash
# 1. Clone the repository
git clone https://github.com/OpenWrkz/OpenBass.git
cd OpenBass

# 2. Open project in Android Studio or build via Gradle
./gradlew assembleDebug

# 3. Install APK on connected device
./gradlew installDebug
```

---

## Contributing

Contributions are welcome! Whether you're fixing bugs, refining DSP curves, or proposing new features:

1. Fork the Project (`https://github.com/OpenWrkz/OpenBass/fork`)
2. Create your Feature Branch (`git checkout -b feature/AcousticEnhancement`)
3. Commit your Changes (`git commit -m 'Add new DSP tuning'`)
4. Push to the Branch (`git push origin feature/AcousticEnhancement`)
5. Open a Pull Request

---

## License

Distributed under the **MIT License**. See [`LICENSE`](LICENSE) for details.

<div align="center">

Built by **Krish Shah** and the open-source community.

</div>
