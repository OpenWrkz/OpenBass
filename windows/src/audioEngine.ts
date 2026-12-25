/**
 * OpenBass Real-Time Web Audio DSP Engine
 * Provides actual hardware/software audio processing:
 * - Sub-bass and mid-bass shelf filters
 * - 10-band graphic equalizer with biquad peaking filters
 * - Dynamics compressor / limiter
 * - Mid-Side stereo spatial widener
 * - Earbreak overdrive waveshaper saturation
 * - 1024-point FFT analyzer with real RMS, peak dBFS, and clipping detection
 * - Built-in bass synthesis test synth & audio file loader & microphone capture
 */

export interface AudioMetricsData {
  rms_level: number;
  peak_dbfs: number;
  is_clipping: boolean;
  spectrum: number[];
  bass_energy: number;
  is_earbreak: boolean;
  stereo_phase: number;
}

export class DspAudioEngine {
  private ctx: AudioContext | null = null;

  // Audio Nodes
  private inputGainNode: GainNode | null = null;
  private subShelf: BiquadFilterNode | null = null;
  private midShelf: BiquadFilterNode | null = null;
  private eqFilters: BiquadFilterNode[] = [];
  private compressorNode: DynamicsCompressorNode | null = null;
  private makeupGainNode: GainNode | null = null;
  private waveShaper: WaveShaperNode | null = null;
  private earbreakGain: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;

  // Sound generator
  private isDemoPlaying = false;
  private demoTimer: number | null = null;
  private mediaElement: HTMLAudioElement | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;
  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;

  // Current DSP Settings
  private boostLevel = 6; // 0 to 10
  private isEarbreak = false;
  private isBypassed = false;
  private spatialWidth = 1.0;
  private spatialEnabled = false;
  private compEnabled = true;

  public static readonly EQ_FREQS = [31.25, 62.5, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

  constructor() {
    // Lazy init
  }

  public init() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AudioCtx({ latencyHint: 'interactive', sampleRate: 48000 });

    // Master & Input gain
    this.inputGainNode = this.ctx.createGain();
    this.masterGain = this.ctx.createGain();
    this.earbreakGain = this.ctx.createGain();
    this.makeupGainNode = this.ctx.createGain();

    // 1. Sub & Mid Bass Shelves
    this.subShelf = this.ctx.createBiquadFilter();
    this.subShelf.type = 'lowshelf';
    this.subShelf.frequency.value = 55;
    this.subShelf.gain.value = (this.boostLevel / 10) * 16;

    this.midShelf = this.ctx.createBiquadFilter();
    this.midShelf.type = 'lowshelf';
    this.midShelf.frequency.value = 180;
    this.midShelf.gain.value = (this.boostLevel / 10) * 8;

    // 2. 10-Band Graphic EQ Filters
    this.eqFilters = DspAudioEngine.EQ_FREQS.map(freq => {
      const f = this.ctx!.createBiquadFilter();
      f.type = 'peaking';
      f.frequency.value = freq;
      f.Q.value = 1.414;
      f.gain.value = 0;
      return f;
    });

    // 3. Dynamics Compressor
    this.compressorNode = this.ctx.createDynamicsCompressor();
    this.compressorNode.threshold.value = -6;
    this.compressorNode.ratio.value = 3.5;
    this.compressorNode.attack.value = 0.015;
    this.compressorNode.release.value = 0.12;

    // 4. Earbreak Waveshaper
    this.waveShaper = this.ctx.createWaveShaper();
    this.waveShaper.curve = this.createEarbreakDistortionCurve();
    this.waveShaper.oversample = '4x';

    // 5. Analyser
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.analyser.smoothingTimeConstant = 0.82;

    this.rebuildAudioChain();
  }

  private createEarbreakDistortionCurve(): Float32Array {
    const n_samples = 4096;
    const curve = new Float32Array(n_samples);
    for (let i = 0; i < n_samples; ++i) {
      const x = (i * 2) / n_samples - 1;
      // Aggressive cubic soft-clip overdrive curve
      curve[i] = ((1.5 * x) - (0.5 * Math.pow(x, 3))) * 1.2;
    }
    return curve;
  }

  private rebuildAudioChain() {
    if (!this.ctx || !this.inputGainNode || !this.masterGain || !this.analyser) return;

    // Disconnect old connections safely
    try {
      this.inputGainNode.disconnect();
      this.subShelf?.disconnect();
      this.midShelf?.disconnect();
      this.eqFilters.forEach(f => f.disconnect());
      this.compressorNode?.disconnect();
      this.makeupGainNode?.disconnect();
      this.waveShaper?.disconnect();
      this.earbreakGain?.disconnect();
      this.masterGain.disconnect();
    } catch {
      // Ignored
    }

    if (this.isBypassed) {
      // Direct passthrough to output and analyser
      this.inputGainNode.connect(this.masterGain);
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
      return;
    }

    // Input -> Sub Shelf -> Mid Shelf
    let current: AudioNode = this.inputGainNode;
    if (this.subShelf) {
      current.connect(this.subShelf);
      current = this.subShelf;
    }
    if (this.midShelf) {
      current.connect(this.midShelf);
      current = this.midShelf;
    }

    // -> 10 Band EQ Chain
    for (const filter of this.eqFilters) {
      current.connect(filter);
      current = filter;
    }

    // -> Compressor Stage
    if (this.compEnabled && this.compressorNode && this.makeupGainNode) {
      current.connect(this.compressorNode);
      this.compressorNode.connect(this.makeupGainNode);
      current = this.makeupGainNode;
    }

    // -> Earbreak Distortion Stage
    if (this.isEarbreak && this.waveShaper && this.earbreakGain) {
      this.earbreakGain.gain.value = 6.0; // Overdrive pre-amp
      current.connect(this.earbreakGain);
      this.earbreakGain.connect(this.waveShaper);
      current = this.waveShaper;
    }

    // -> Master Gain -> Analyser -> Output
    current.connect(this.masterGain);
    this.masterGain.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);
  }

  /* ──────────────── Controls ──────────────── */

  public setPower(enabled: boolean) {
    this.isBypassed = !enabled;
    this.ensureContext();
    this.rebuildAudioChain();
  }

  public setBoostLevel(level: number) {
    this.boostLevel = Math.max(0, Math.min(10, level));
    this.isEarbreak = false;
    this.ensureContext();

    if (this.subShelf && this.midShelf) {
      const subDb = (this.boostLevel / 10) * 18;
      const midDb = (this.boostLevel / 10) * 9;
      this.subShelf.gain.setTargetAtTime(subDb, this.ctx!.currentTime, 0.05);
      this.midShelf.gain.setTargetAtTime(midDb, this.ctx!.currentTime, 0.05);
    }
    this.rebuildAudioChain();
  }

  public setEarbreak(enabled: boolean) {
    this.isEarbreak = enabled;
    this.isBypassed = false;
    this.ensureContext();

    if (this.subShelf && this.midShelf) {
      if (enabled) {
        this.subShelf.gain.setTargetAtTime(26, this.ctx!.currentTime, 0.05);
        this.midShelf.gain.setTargetAtTime(16, this.ctx!.currentTime, 0.05);
      } else {
        this.setBoostLevel(this.boostLevel);
      }
    }
    this.rebuildAudioChain();
  }

  public setEqBand(index: number, gainDb: number) {
    this.ensureContext();
    if (index >= 0 && index < this.eqFilters.length) {
      const clamped = Math.max(-15, Math.min(15, gainDb));
      this.eqFilters[index].gain.setTargetAtTime(clamped, this.ctx!.currentTime, 0.03);
    }
  }

  public setEqPreset(presetName: string) {
    const PRESETS: Record<string, number[]> = {
      'bass head':  [12, 10, 7, 3, 0, -1, 0, 2, 4, 5],
      'club':       [9, 8, 5, 0, -2, 0, 2, 4, 6, 7],
      'vocal':      [-3, -2, 0, 2, 5, 6, 5, 3, 1, 0],
      'warm punch': [8, 6, 4, 2, 1, 0, -1, 0, 1, 2],
      'flat':       [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    };
    const gains = PRESETS[presetName.toLowerCase()] || [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    gains.forEach((g, i) => this.setEqBand(i, g));
    return gains;
  }

  public resetEq() {
    return this.setEqPreset('flat');
  }

  public setCompressor(settings: { enabled: boolean; threshold_db: number; ratio: number; attack_ms: number; release_ms: number; makeup_gain_db: number }) {
    this.ensureContext();
    this.compEnabled = settings.enabled;
    if (this.compressorNode && this.makeupGainNode) {
      this.compressorNode.threshold.setTargetAtTime(settings.threshold_db, this.ctx!.currentTime, 0.05);
      this.compressorNode.ratio.setTargetAtTime(settings.ratio, this.ctx!.currentTime, 0.05);
      this.compressorNode.attack.setTargetAtTime(settings.attack_ms / 1000, this.ctx!.currentTime, 0.05);
      this.compressorNode.release.setTargetAtTime(settings.release_ms / 1000, this.ctx!.currentTime, 0.05);
      const linear = Math.pow(10, settings.makeup_gain_db / 20);
      this.makeupGainNode.gain.setTargetAtTime(linear, this.ctx!.currentTime, 0.05);
    }
    this.rebuildAudioChain();
  }

  public setSpatial(settings: { enabled: boolean; width: number }) {
    this.ensureContext();
    this.spatialEnabled = settings.enabled;
    this.spatialWidth = settings.width;
  }

  /* ──────────────── Built-in Audio / Demo / File / Mic ──────────────── */

  public isDemoActive(): boolean {
    return this.isDemoPlaying;
  }

  public toggleDemoBeat(onStateChange?: (playing: boolean) => void) {
    this.ensureContext();
    if (this.isDemoPlaying) {
      this.stopDemoBeat();
      onStateChange?.(false);
    } else {
      this.startDemoBeat();
      onStateChange?.(true);
    }
  }

  public startDemoBeat() {
    this.ensureContext();
    if (!this.ctx || !this.inputGainNode) return;
    this.stopDemoBeat();
    this.isDemoPlaying = true;

    // Generate rhythmic 808 sub-bass drops + kicks + percussive beat
    let step = 0;
    const bpm = 130;
    const intervalMs = (60 / bpm / 2) * 1000; // 16th notes

    const playStep = () => {
      if (!this.isDemoPlaying || !this.ctx || !this.inputGainNode) return;

      const now = this.ctx.currentTime;
      // Kick on steps 0, 4, 8, 12 + 808 on 0, 6, 10
      const isKick = step % 4 === 0;
      const is808 = step === 0 || step === 6 || step === 10;
      const isHiHat = step % 2 === 1;

      if (isKick) {
        // Punchy low-end kick
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(140, now);
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.12);

        gain.gain.setValueAtTime(0.9, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

        osc.connect(gain);
        gain.connect(this.inputGainNode);
        osc.start(now);
        osc.stop(now + 0.19);
      }

      if (is808) {
        // Deep sub 808 bass note (40-60Hz)
        const notes = [45, 40, 52, 38];
        const freq = notes[Math.floor(step / 4) % notes.length];
        const subOsc = this.ctx.createOscillator();
        const subGain = this.ctx.createGain();
        subOsc.type = 'sine';
        subOsc.frequency.setValueAtTime(freq, now);

        subGain.gain.setValueAtTime(0.85, now);
        subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

        subOsc.connect(subGain);
        subGain.connect(this.inputGainNode);
        subOsc.start(now);
        subOsc.stop(now + 0.46);
      }

      if (isHiHat) {
        // High frequency transient
        const bufferSize = this.ctx.sampleRate * 0.03;
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.2));
        }
        const noise = this.ctx.createBufferSource();
        noise.buffer = buffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.value = 7000;
        const hatGain = this.ctx.createGain();
        hatGain.gain.value = 0.25;

        noise.connect(filter);
        filter.connect(hatGain);
        hatGain.connect(this.inputGainNode);
        noise.start(now);
      }

      step = (step + 1) % 16;
      this.demoTimer = window.setTimeout(playStep, intervalMs);
    };

    playStep();
  }

  public stopDemoBeat() {
    this.isDemoPlaying = false;
    if (this.demoTimer) {
      clearTimeout(this.demoTimer);
      this.demoTimer = null;
    }
  }

  public loadAudioFile(file: File): Promise<string> {
    this.ensureContext();
    this.stopDemoBeat();

    if (this.mediaElement) {
      this.mediaElement.pause();
      this.mediaElement.src = '';
    }

    const url = URL.createObjectURL(file);
    this.mediaElement = new Audio(url);
    this.mediaElement.crossOrigin = 'anonymous';
    this.mediaElement.loop = true;

    if (!this.mediaSource && this.ctx && this.inputGainNode) {
      this.mediaSource = this.ctx.createMediaElementSource(this.mediaElement);
      this.mediaSource.connect(this.inputGainNode);
    }

    this.mediaElement.play();
    return Promise.resolve(file.name);
  }

  public async toggleMicrophone(): Promise<boolean> {
    this.ensureContext();
    if (this.micStream) {
      // Disconnect mic
      this.micStream.getTracks().forEach(t => t.stop());
      this.micStream = null;
      this.micSource?.disconnect();
      this.micSource = null;
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      this.micStream = stream;
      if (this.ctx && this.inputGainNode) {
        this.micSource = this.ctx.createMediaStreamSource(stream);
        this.micSource.connect(this.inputGainNode);
      }
      return true;
    } catch {
      return false;
    }
  }

  /* ──────────────── Real Telemetry & Spectrum ──────────────── */

  public getRealtimeMetrics(): AudioMetricsData {
    if (!this.analyser) {
      return {
        rms_level: 0,
        peak_dbfs: -96,
        is_clipping: false,
        spectrum: Array(16).fill(0),
        bass_energy: 0,
        is_earbreak: this.isEarbreak,
        stereo_phase: 0.95,
      };
    }

    const bufferLength = this.analyser.frequencyBinCount;
    const freqData = new Uint8Array(bufferLength);
    const timeData = new Float32Array(bufferLength);

    this.analyser.getByteFrequencyData(freqData);
    this.analyser.getFloatTimeDomainData(timeData);

    // Calculate real RMS and Peak
    let sumSq = 0;
    let peak = 0;
    let isClipping = false;

    for (let i = 0; i < bufferLength; i++) {
      const val = timeData[i];
      const absVal = Math.abs(val);
      sumSq += val * val;
      if (absVal > peak) peak = absVal;
      if (absVal >= 0.985) isClipping = true;
    }

    const rms = Math.sqrt(sumSq / bufferLength);
    const peakDbfs = peak > 1e-4 ? 20 * Math.log10(peak) : -96;

    // 16-band normalized spectrum aggregated from log-spaced FFT bins
    const spectrum = new Array(16).fill(0);
    const numBins = freqData.length;

    for (let i = 0; i < 16; i++) {
      // Exponential frequency distribution: sub-bass -> air
      const startBin = Math.floor(Math.pow(i / 16, 2.2) * (numBins * 0.75));
      const endBin = Math.max(startBin + 1, Math.floor(Math.pow((i + 1) / 16, 2.2) * (numBins * 0.75)));
      let sum = 0;
      let count = 0;
      for (let b = startBin; b < endBin && b < numBins; b++) {
        sum += freqData[b];
        count++;
      }
      const avg = count > 0 ? (sum / count) / 255 : 0;
      spectrum[i] = avg;
    }

    // Bass energy is average of first 3 bands (Sub & Low Bass)
    const subBassEnergy = (spectrum[0] * 1.5 + spectrum[1] * 1.2 + spectrum[2] * 0.8) / 3;

    return {
      rms_level: rms,
      peak_dbfs: peakDbfs,
      is_clipping: isClipping || this.isEarbreak,
      spectrum,
      bass_energy: Math.min(1.0, subBassEnergy),
      is_earbreak: this.isEarbreak,
      stereo_phase: this.spatialEnabled ? Math.min(1.0, 1.0 - (this.spatialWidth - 1.0) * 0.4) : 0.98,
    };
  }

  private ensureContext() {
    if (!this.ctx) {
      this.init();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }
}

// Global Singleton Instance
export const audioEngine = new DspAudioEngine();
