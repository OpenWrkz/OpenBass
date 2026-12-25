import { useEffect, useRef, useState } from "react";
import { getMetrics, SILENCE, type Metrics } from "./api";

type Listener = (metrics: Metrics) => void;

const listeners = new Set<Listener>();
let latest: Metrics = SILENCE;
let timer: number | undefined;
let busy = false;

async function poll() {
  if (busy || document.hidden) return;
  busy = true;
  try {
    latest = await getMetrics();
  } catch {
    latest = SILENCE;
  } finally {
    busy = false;
  }
  listeners.forEach((listen) => listen(latest));
}

/** One shared poll of the live meters, running only while something is watching. */
function watch(listener: Listener) {
  listeners.add(listener);
  timer ??= window.setInterval(poll, 33);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      window.clearInterval(timer);
      timer = undefined;
    }
  };
}

/**
 * Calls `draw` every frame with smoothed readings: quick to rise, slow to fall.
 * Drawing goes straight to the DOM, so 60 fps meters don't re-render React.
 */
export function useMeterFrame(draw: (metrics: Metrics) => void) {
  const drawRef = useRef(draw);
  drawRef.current = draw;

  useEffect(() => {
    const smooth: Metrics = { ...SILENCE, spectrum: [...SILENCE.spectrum] };
    const stop = watch(() => {});
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const dt = Math.min(0.1, Math.max(0, now - last) / 1000);
      last = now;
      const ease = (from: number, to: number) =>
        from + (to - from) * (1 - Math.exp(-dt * (to > from ? 40 : 9)));
      smooth.bass_level = ease(smooth.bass_level, latest.bass_level);
      smooth.spectrum = smooth.spectrum.map((v, i) => ease(v, latest.spectrum[i] ?? 0));
      smooth.signal = latest.signal;
      drawRef.current(smooth);
      frame = requestAnimationFrame(tick);
    });
    return () => {
      stop();
      cancelAnimationFrame(frame);
    };
  }, []);
}

/** Readings for text, refreshed four times a second so they stay legible. */
export function useMeterText(): Metrics {
  const [metrics, setMetrics] = useState(latest);
  useEffect(() => {
    const stop = watch(() => {});
    const id = window.setInterval(() => setMetrics(latest), 250);
    return () => {
      stop();
      window.clearInterval(id);
    };
  }, []);
  return metrics;
}
