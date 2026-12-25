/**
 * A short drum-and-bass loop, so people can hear the boost without opening
 * another app. It plays like any other sound, so Equalizer APO processes it.
 */
const STEP_SECONDS = 60 / 120 / 4;
const KICKS = [0, 4, 8, 12];
const BASS_NOTES: Record<number, number> = { 0: 45, 6: 45, 10: 52, 14: 39 };

export class TestBeat {
  private ctx: AudioContext | null = null;
  private timer: number | undefined;

  start() {
    this.stop();
    const ctx = new AudioContext();
    const out = ctx.createGain();
    out.gain.value = 0.5;
    out.connect(ctx.destination);
    this.ctx = ctx;

    let step = 0;
    let at = ctx.currentTime + 0.05;
    const schedule = () => {
      // Queue slightly ahead on the audio clock; timers alone drift.
      while (at < ctx.currentTime + 0.2) {
        if (KICKS.includes(step)) this.tone(ctx, out, at, 130, 45, 0.7, 0.2);
        const note = BASS_NOTES[step];
        if (note) this.tone(ctx, out, at, note, note, 0.45, 0.42);
        if (step % 4 === 2) this.tone(ctx, out, at, 7000, 5000, 0.05, 0.04);
        step = (step + 1) % 16;
        at += STEP_SECONDS;
      }
    };
    schedule();
    this.timer = window.setInterval(schedule, 60);
  }

  stop() {
    window.clearInterval(this.timer);
    void this.ctx?.close();
    this.ctx = null;
  }

  private tone(
    ctx: AudioContext,
    out: AudioNode,
    at: number,
    from: number,
    to: number,
    volume: number,
    length: number
  ) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + length * 0.5);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(gain).connect(out);
    osc.start(at);
    osc.stop(at + length + 0.02);
  }
}
