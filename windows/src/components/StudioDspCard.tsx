import React from 'react';
import { RotateCcw } from 'lucide-react';

export interface CompressorSettings {
  enabled: boolean;
  threshold_db: number;
  ratio: number;
  attack_ms: number;
  release_ms: number;
  makeup_gain_db: number;
}

export interface SpatialSettings {
  enabled: boolean;
  width: number; // 0.0 to 2.0
}

interface Props {
  compressor: CompressorSettings;
  spatial: SpatialSettings;
  onCompressorChange: (s: CompressorSettings) => void;
  onSpatialChange: (s: SpatialSettings) => void;
  onResetCompressor: () => void;
  onResetSpatial: () => void;
}

export const StudioDspCard: React.FC<Props> = ({
  compressor,
  spatial,
  onCompressorChange,
  onSpatialChange,
  onResetCompressor,
  onResetSpatial,
}) => {
  const compSliders: Array<{ key: keyof CompressorSettings; label: string; min: number; max: number; step: number; unit: string }> = [
    { key: 'threshold_db',   label: 'Threshold',    min: -30,  max: 0,   step: 0.5, unit: ' dB'   },
    { key: 'ratio',          label: 'Ratio',         min: 1,    max: 12,  step: 0.5, unit: ' : 1' },
    { key: 'makeup_gain_db', label: 'Makeup Gain',   min: 0,    max: 10,  step: 0.5, unit: ' dB'   },
    { key: 'attack_ms',      label: 'Attack',        min: 1,    max: 100, step: 1,   unit: ' ms'   },
    { key: 'release_ms',     label: 'Release',       min: 10,   max: 500, step: 5,   unit: ' ms'   },
  ];

  // Soundstage description based on width
  const soundstageLabel = !spatial.enabled
    ? 'Bypassed (Native Stereo)'
    : spatial.width <= 0.1
    ? 'Mono (Collapsed Center)'
    : spatial.width < 0.9
    ? 'Narrow Focus'
    : spatial.width <= 1.1
    ? 'Standard Stereo (90°)'
    : spatial.width < 1.6
    ? 'Expanded Soundstage (140°)'
    : 'Ultra-Wide Spatial 3D (180°)';

  return (
    <div className="card-row">
      {/* ── 1. Dynamics Compressor / Limiter ── */}
      <div className="card-subpanel">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-1)' }}>Compressor / Limiter</div>
            <div style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 2 }}>
              Punch limiter &amp; transient protection
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              onClick={onResetCompressor}
              className="reset-btn"
              title="Reset compressor to defaults"
            >
              <RotateCcw size={11} />
              <span>Reset</span>
            </button>
            <div
              className={`switch ${compressor.enabled ? 'on' : ''}`}
              onClick={() => onCompressorChange({ ...compressor, enabled: !compressor.enabled })}
            />
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, opacity: compressor.enabled ? 1 : 0.45, transition: 'opacity 0.2s' }}>
          {compSliders.map(({ key, label, min, max, step, unit }) => {
            const val = compressor[key] as number;
            return (
              <div key={key} className="slider-row">
                <div className="slider-label">
                  <span>{label}</span>
                  <span>{typeof val === 'number' && val > 0 && key === 'makeup_gain_db' ? `+${val.toFixed(1)}` : val.toFixed(1)}{unit}</span>
                </div>
                <input
                  type="range"
                  min={min}
                  max={max}
                  step={step}
                  value={val}
                  disabled={!compressor.enabled}
                  onChange={e => onCompressorChange({ ...compressor, [key]: Number(e.target.value) })}
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* ── 2. Modern Stereo Spatial Radar / Soundstage ── */}
      <div className="card-subpanel">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-1)' }}>Spatial Audio Widener</div>
            <div style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 2 }}>
              Mid-Side acoustic soundstage expansion
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              onClick={onResetSpatial}
              className="reset-btn"
              title="Reset width to 100% (Standard Stereo)"
            >
              <RotateCcw size={11} />
              <span>Reset</span>
            </button>
            <div
              className={`switch ${spatial.enabled ? 'on' : ''}`}
              onClick={() => onSpatialChange({ ...spatial, enabled: !spatial.enabled })}
            />
          </div>
        </div>

        {/* High-Tech Stereo Field Radar */}
        <div className="spatial-radar-container">
          <svg viewBox="0 0 320 160" className="spatial-radar-svg">
            <defs>
              <radialGradient id="radarGlow" cx="50%" cy="100%" r="90%">
                <stop offset="0%" stopColor="#00CFFF" stopOpacity={spatial.enabled ? "0.28" : "0.05"} />
                <stop offset="60%" stopColor="#0066FF" stopOpacity={spatial.enabled ? "0.12" : "0.02"} />
                <stop offset="100%" stopColor="#000000" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="beamGrad" x1="0%" y1="100%" x2="0%" y2="0%">
                <stop offset="0%" stopColor="#00CFFF" stopOpacity="0.6" />
                <stop offset="100%" stopColor="#00CFFF" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Radar concentric arcs */}
            <path d="M 40 150 A 120 120 0 0 1 280 150" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="1" strokeDasharray="3 3" />
            <path d="M 80 150 A 80 80 0 0 1 240 150" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="1" strokeDasharray="3 3" />
            <path d="M 120 150 A 40 40 0 0 1 200 150" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />

            {/* Dynamic Soundstage Acoustic Cone */}
            {(() => {
              const widthFactor = spatial.enabled ? spatial.width : 1.0;
              const halfAngle = Math.min(85, Math.max(5, widthFactor * 45)); // 5 deg (mono) to 90 deg (ultra wide)
              const rad = (halfAngle * Math.PI) / 180;
              const radius = 130;
              const leftX = 160 - Math.sin(rad) * radius;
              const leftY = 150 - Math.cos(rad) * radius;
              const rightX = 160 + Math.sin(rad) * radius;
              const rightY = 150 - Math.cos(rad) * radius;

              return (
                <>
                  {/* Acoustic field fill */}
                  <path
                    d={`M 160 150 L ${leftX} ${leftY} A ${radius} ${radius} 0 0 1 ${rightX} ${rightY} Z`}
                    fill="url(#radarGlow)"
                  />
                  {/* Left Boundary Vector */}
                  <line
                    x1="160" y1="150" x2={leftX} y2={leftY}
                    stroke={spatial.enabled ? "#00CFFF" : "rgba(255,255,255,0.15)"}
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  {/* Right Boundary Vector */}
                  <line
                    x1="160" y1="150" x2={rightX} y2={rightY}
                    stroke={spatial.enabled ? "#00CFFF" : "rgba(255,255,255,0.15)"}
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  {/* Left Speaker Node */}
                  <circle cx={leftX} cy={leftY} r="5" fill="#00CFFF" />
                  {/* Right Speaker Node */}
                  <circle cx={rightX} cy={rightY} r="5" fill="#00CFFF" />
                </>
              );
            })()}

            {/* Center Listener Node */}
            <circle cx="160" cy="150" r="7" fill="#080A0F" stroke="#00CFFF" strokeWidth="2" />
            <circle cx="160" cy="150" r="3" fill="#00CFFF" />

            {/* Labels */}
            <text x="30" y="155" fill="rgba(255,255,255,0.3)" fontSize="10" fontFamily="var(--mono)">-90° (L)</text>
            <text x="250" y="155" fill="rgba(255,255,255,0.3)" fontSize="10" fontFamily="var(--mono)">+90° (R)</text>
            <text x="160" y="24" textAnchor="middle" fill={spatial.enabled ? "#00CFFF" : "var(--text-3)"} fontSize="11" fontWeight="600" fontFamily="var(--mono)">
              {soundstageLabel}
            </text>
          </svg>
        </div>

        {/* Width Slider Control */}
        <div style={{ opacity: spatial.enabled ? 1 : 0.45, transition: 'opacity 0.2s', marginTop: 16 }}>
          <div className="slider-row">
            <div className="slider-label">
              <span>Stereo Width</span>
              <span>{Math.round(spatial.width * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={2}
              step={0.05}
              value={spatial.width}
              disabled={!spatial.enabled}
              onChange={e => onSpatialChange({ ...spatial, width: Number(e.target.value) })}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-3)', fontFamily: 'var(--mono)', marginTop: 4 }}>
              <span>0% (Mono)</span>
              <span>100% (Stereo)</span>
              <span>200% (Ultra-Wide)</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
