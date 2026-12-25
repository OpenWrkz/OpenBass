import React, { useEffect, useRef, useState } from 'react';
import { AudioMetricsData } from '../audioEngine';

interface Props {
  metrics: AudioMetricsData;
  level: number; // 0 to 10
  isEnabled: boolean;
  isEarbreak: boolean;
}

const FREQ_LABELS = ['30', '60', '120', '250', '500', '1k', '2k', '4k', '8k', '16k', '', '', '', '', '', ''];

export const AnalyticsCard: React.FC<Props> = ({ metrics, level, isEnabled, isEarbreak }) => {
  // Animate spectrum bars even when idle by gently decaying them
  const [displaySpectrum, setDisplaySpectrum] = useState<number[]>(Array(16).fill(0));
  const prevSpec = useRef<number[]>(Array(16).fill(0));

  useEffect(() => {
    setDisplaySpectrum(prev => prev.map((old, i) => {
      const target = metrics.spectrum[i] ?? 0;
      // Smooth decay: if target > old snap up fast, else decay down slowly
      if (target > old) return target;
      return Math.max(0, old * 0.88);
    }));
    prevSpec.current = metrics.spectrum;
  }, [metrics.spectrum]);

  // Simulate plausible telemetry based on DSP state when no audio is routed
  const hasRealSignal = metrics.rms_level > 0.001;

  const displayPeak = hasRealSignal
    ? metrics.peak_dbfs
    : isEarbreak
      ? -2.1
      : isEnabled
        ? -18 + level * 1.5
        : -96;

  const displayBassEnergy = hasRealSignal
    ? metrics.bass_energy
    : isEarbreak
      ? 0.92
      : isEnabled
        ? (level / 10) * 0.75
        : 0;

  const displayStereoPhase = metrics.stereo_phase;
  const isClipping = hasRealSignal ? metrics.is_clipping : isEarbreak;

  // Simulated spectrum when no real audio input
  const finalSpectrum = hasRealSignal ? displaySpectrum : displaySpectrum.map((val, i) => {
    const simBase = isEarbreak
      ? (i < 4 ? 0.7 + Math.random() * 0.25 : i < 8 ? 0.3 + Math.random() * 0.2 : 0.05 + Math.random() * 0.1)
      : isEnabled
        ? (i < 4 ? (level / 10) * 0.55 + Math.random() * 0.05 : i < 8 ? (level / 10) * 0.25 : 0.04 + Math.random() * 0.04)
        : 0.01 + Math.random() * 0.015;

    // Decay toward simulation over time
    return Math.max(0, Math.min(1, val * 0.85 + simBase * 0.15));
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Header — no pill */}
      <div>
        <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-1)' }}>Signal Telemetry</div>
        <div style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 2 }}>
          48 kHz · 32-bit Float · Processing Level {level}/10
        </div>
      </div>

      {/* Tip: Connect audio source */}
      {!hasRealSignal && (
        <div style={{
          background: 'rgba(0,207,255,0.04)',
          border: '1px solid rgba(0,207,255,0.12)',
          borderRadius: 10,
          padding: '10px 14px',
          fontSize: 11,
          color: 'var(--text-3)',
          lineHeight: 1.5,
        }}>
          Route audio through OpenBass to see live telemetry. Use the test beat in the main view or play any audio.
        </div>
      )}

      {/* 16-Band Spectrum */}
      <div className="spectrum-container">
        <div className="spectrum-grid">
          {finalSpectrum.map((val, i) => {
            const heightPct = Math.max(3, Math.min(100, val * 100));
            const isSub = i < 4;
            const isMid = i >= 4 && i < 10;

            const barColor = isEarbreak
              ? `rgba(255, 59, 48, ${0.4 + val * 0.6})`
              : isSub
                ? `rgba(0, 207, 255, ${0.5 + val * 0.5})`
                : isMid
                  ? `rgba(0, 140, 255, ${0.4 + val * 0.5})`
                  : `rgba(139, 143, 168, ${0.3 + val * 0.4})`;

            return (
              <div key={i} className="spectrum-bar-wrap">
                <div
                  className="spectrum-bar"
                  style={{
                    height: `${heightPct}%`,
                    background: barColor,
                    boxShadow: isSub && val > 0.4
                      ? `0 0 8px ${isEarbreak ? 'rgba(255,59,48,0.5)' : 'rgba(0,207,255,0.4)'}`
                      : 'none',
                    transition: 'height 0.06s ease',
                  }}
                />
              </div>
            );
          })}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8, padding: '0 4px' }}>
          {FREQ_LABELS.slice(0, 10).map((l, i) => (
            <span key={i} style={{ fontSize: 9, color: 'var(--text-3)', fontFamily: 'var(--mono)' }}>{l}</span>
          ))}
        </div>
      </div>

      {/* Metric Cards */}
      <div className="metrics-row">
        {/* Peak dBFS */}
        <div className="metric-box">
          <div className="metric-label">Peak Signal</div>
          <div
            className="metric-value"
            style={{
              color: isClipping
                ? 'var(--red)'
                : displayPeak > -3
                  ? 'var(--amber)'
                  : 'var(--text-1)',
            }}
          >
            {displayPeak <= -90 ? '−∞' : `${displayPeak > 0 ? '+' : ''}${displayPeak.toFixed(1)}`}
          </div>
          <div className="metric-sub">dBFS True Peak</div>
        </div>

        {/* Sub-Bass Energy */}
        <div className="metric-box">
          <div className="metric-label">Sub-Bass Energy</div>
          <div className="metric-value" style={{ color: 'var(--cyan)' }}>
            {Math.round(displayBassEnergy * 100)}%
          </div>
          <div className="metric-sub">20–120Hz Excursion</div>
        </div>

        {/* Stereo Phase */}
        <div className="metric-box">
          <div className="metric-label">Stereo Correlation</div>
          <div className="metric-value" style={{ color: '#34D399' }}>
            +{displayStereoPhase.toFixed(2)}
          </div>
          <div className="metric-sub">In-Phase Coherence</div>
        </div>
      </div>
    </div>
  );
};
