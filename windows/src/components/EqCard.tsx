import React, { useMemo } from 'react';
import { RotateCcw } from 'lucide-react';

const FREQUENCIES = ['31Hz', '62Hz', '125Hz', '250Hz', '500Hz', '1kHz', '2kHz', '4kHz', '8kHz', '16kHz'];
const PRESETS: Record<string, number[]> = {
  'Bass Head':  [12, 10, 7, 3, 0, -1, 0, 2, 4, 5],
  'Club':       [9, 8, 5, 0, -2, 0, 2, 4, 6, 7],
  'Vocal':      [-3, -2, 0, 2, 5, 6, 5, 3, 1, 0],
  'Warm Punch': [8, 6, 4, 2, 1, 0, -1, 0, 1, 2],
  'Flat':       [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
};

interface Props {
  bands: number[];
  onBandChange: (index: number, gainDb: number) => void;
  onPresetSelect: (presetName: string) => void;
  onReset: () => void;
}

export const EqCard: React.FC<Props> = ({ bands, onBandChange, onPresetSelect, onReset }) => {
  const VIEW_WIDTH = 700;
  const VIEW_HEIGHT = 150;
  const PADDING_X = 35;
  const MID_Y = VIEW_HEIGHT / 2;

  // Real-Time Frequency Response Spline Path
  const { curvePath, fillPath, pointCoords } = useMemo(() => {
    const usableWidth = VIEW_WIDTH - PADDING_X * 2;

    const pts = bands.map((gain, i) => {
      const x = PADDING_X + (i / (bands.length - 1)) * usableWidth;
      // -15dB maps to VIEW_HEIGHT - 18, +15dB maps to 18
      const y = MID_Y - (gain / 15) * (MID_Y - 20);
      return { x, y, gain };
    });

    if (pts.length === 0) return { curvePath: '', fillPath: '', pointCoords: [] };

    let path = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cpX = (p0.x + p1.x) / 2;
      path += ` C ${cpX} ${p0.y}, ${cpX} ${p1.y}, ${p1.x} ${p1.y}`;
    }

    const fill = `${path} L ${pts[pts.length - 1].x} ${VIEW_HEIGHT} L ${pts[0].x} ${VIEW_HEIGHT} Z`;
    return { curvePath: path, fillPath: fill, pointCoords: pts };
  }, [bands]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 860, margin: '0 auto', width: '100%' }}>
      {/* Top Presets & Controls Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 12, color: 'var(--text-3)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>Presets:</span>
          {Object.keys(PRESETS).map(name => (
            <button
              key={name}
              onClick={() => onPresetSelect(name)}
              className="preset-btn"
            >
              {name}
            </button>
          ))}
        </div>

        <button
          onClick={onReset}
          className="reset-btn"
          title="Reset EQ to flat (0 dB)"
        >
          <RotateCcw size={11} />
          <span>Reset Flat</span>
        </button>
      </div>

      {/* Proportional Studio EQ Curve Visualizer */}
      <div className="eq-curve-container">
        <svg viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`} className="eq-curve-svg">
          <defs>
            <linearGradient id="eqFillGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#00CFFF" stopOpacity="0.25" />
              <stop offset="60%" stopColor="#0066FF" stopOpacity="0.08" />
              <stop offset="100%" stopColor="#00CFFF" stopOpacity="0.0" />
            </linearGradient>
            <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>

          {/* Reference Grid lines */}
          <line x1={PADDING_X} y1={MID_Y - 45} x2={VIEW_WIDTH - PADDING_X} y2={MID_Y - 45} stroke="rgba(255,255,255,0.04)" strokeDasharray="3 3" />
          <line x1={PADDING_X} y1={MID_Y} x2={VIEW_WIDTH - PADDING_X} y2={MID_Y} stroke="rgba(255,255,255,0.09)" />
          <line x1={PADDING_X} y1={MID_Y + 45} x2={VIEW_WIDTH - PADDING_X} y2={MID_Y + 45} stroke="rgba(255,255,255,0.04)" strokeDasharray="3 3" />

          {/* Grid dB Text Labels */}
          <text x={12} y={MID_Y - 42} fill="rgba(255,255,255,0.25)" fontSize="9" fontFamily="var(--mono)">+10dB</text>
          <text x={18} y={MID_Y + 3} fill="rgba(255,255,255,0.4)" fontSize="9" fontFamily="var(--mono)">0dB</text>
          <text x={12} y={MID_Y + 48} fill="rgba(255,255,255,0.25)" fontSize="9" fontFamily="var(--mono)">-10dB</text>

          {/* Curve Area Fill */}
          <path d={fillPath} fill="url(#eqFillGrad)" />

          {/* Glowing EQ Curve Trace */}
          <path
            d={curvePath}
            fill="none"
            stroke="#00CFFF"
            strokeWidth="2.5"
            strokeLinecap="round"
            filter="url(#glow)"
          />

          {/* Band Intersect Nodes */}
          {pointCoords.map((pt, idx) => (
            <g key={idx}>
              <circle
                cx={pt.x}
                cy={pt.y}
                r="4.5"
                fill="#080A0F"
                stroke="#00CFFF"
                strokeWidth="2"
              />
              <circle
                cx={pt.x}
                cy={pt.y}
                r="2"
                fill="#FFFFFF"
              />
            </g>
          ))}
        </svg>
      </div>

      {/* 10 Clean Vertical Faders */}
      <div className="eq-fader-rack">
        {bands.map((gain, i) => (
          <div key={i} className="eq-fader-col">
            <div className="eq-val" style={{ color: gain > 0 ? 'var(--cyan)' : gain < 0 ? '#8B8FA8' : 'var(--text-3)' }}>
              {gain > 0 ? `+${gain.toFixed(0)}` : gain.toFixed(0)}
            </div>
            <div className="eq-fader-wrap">
              <input
                type="range"
                className="eq-fader"
                min={-15}
                max={15}
                step={0.5}
                value={gain}
                onChange={e => onBandChange(i, Number(e.target.value))}
              />
            </div>
            <div className="eq-freq">{FREQUENCIES[i]}</div>
          </div>
        ))}
      </div>
    </div>
  );
};
