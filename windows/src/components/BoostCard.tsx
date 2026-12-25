import React from 'react';
import { AlertTriangle } from 'lucide-react';

interface BoostCardProps {
  isEnabled: boolean;
  level: number;
  isEarbreak: boolean;
  onLevelChange: (newLevel: number) => void;
  onToggleEarbreak: () => void;
}

export const BoostCard: React.FC<BoostCardProps> = ({
  isEnabled,
  level,
  isEarbreak,
  onLevelChange,
  onToggleEarbreak,
}) => {
  const presets = [
    { label: 'Low', level: 300, desc: 'Warm Sub-Bass' },
    { label: 'Medium', level: 600, desc: 'Heavy Punch' },
    { label: 'Heavy', level: 1000, desc: 'Max Sub Overdrive' },
  ];

  return (
    <div className="glass-card p-6 flex flex-col gap-6">
      {/* Header Row */}
      <div className="flex items-center justify-between">
        <div>
          <span className="text-[11px] font-bold text-gray-400 tracking-wider uppercase font-mono">
            BOOST STRENGTH
          </span>
          <p className="text-xs text-gray-500 mt-0.5">Hardware-accelerated low-frequency synthesis</p>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`text-2xl font-black font-mono tracking-tight ${
              isEarbreak
                ? 'text-red-500 drop-shadow-[0_0_12px_rgba(255,59,48,0.6)]'
                : isEnabled
                ? 'text-cyan-400 drop-shadow-[0_0_10px_rgba(0,240,255,0.4)]'
                : 'text-gray-500'
            }`}
          >
            {isEarbreak ? 'Level 15/10' : `Level ${Math.round(level / 100)}/10`}
          </span>
        </div>
      </div>

      {/* Main Boost Slider */}
      <div className="flex flex-col gap-2">
        <div className="relative flex items-center">
          <input
            type="range"
            min="0"
            max="1000"
            step="10"
            value={isEarbreak ? 1000 : level}
            disabled={!isEnabled || isEarbreak}
            onChange={(e) => onLevelChange(Number(e.target.value))}
            className={isEarbreak ? 'slider-danger' : ''}
          />
        </div>
        <div className="flex justify-between text-[11px] text-gray-500 font-mono px-1">
          <span>0 (Bypass)</span>
          <span>5/10 (Mid)</span>
          <span>10/10 (Heavy Overdrive)</span>
        </div>
      </div>

      {/* Segmented Control Pills */}
      <div className="grid grid-cols-3 gap-2 p-1 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
        {presets.map((preset) => {
          const isSelected = !isEarbreak && Math.abs(level - preset.level) < 150;
          return (
            <button
              key={preset.label}
              onClick={() => onLevelChange(preset.level)}
              disabled={!isEnabled}
              className={`flex flex-col items-center py-2.5 px-3 rounded-xl transition-all ${
                isSelected && isEnabled
                  ? 'bg-white/15 text-white shadow-md border border-white/20'
                  : 'text-gray-400 hover:text-gray-200 hover:bg-white/[0.04]'
              }`}
            >
              <span className="text-sm font-bold">{preset.label}</span>
              <span className="text-[10px] text-gray-500">{preset.desc}</span>
            </button>
          );
        })}
      </div>

      {/* Special Extreme Mode: Earbreak Button */}
      <button
        onClick={onToggleEarbreak}
        className={`w-full py-3 px-4 rounded-2xl font-bold text-sm tracking-wide transition-all border ${
          isEarbreak
            ? 'bg-red-500 text-white border-red-400 shadow-[0_0_24px_rgba(255,59,48,0.55)] animate-pulse'
            : 'bg-red-500/10 text-red-400 border-red-500/25 hover:bg-red-500/20 hover:border-red-500/40'
        }`}
      >
        {isEarbreak ? 'Earbreak Active' : 'Earbreak'}
      </button>

      {/* Acoustic Warning Card */}
      <div className="glass-card-warning p-4 flex gap-3 items-start">
        <AlertTriangle size={18} className="text-amber-400 shrink-0 mt-0.5" />
        <div className="text-xs space-y-1">
          <p className="font-bold text-amber-300">Hearing &amp; Health Advisory</p>
          <p className="text-amber-200/70 text-[11px] leading-relaxed">
            Extreme bass pressure levels (8–10 / Earbreak) at high volume can cause permanent hearing loss and acoustic trauma. At $\ge 70\%$ system volume on Heavy, heavy intentional DAC clipping and acoustic static will occur.
          </p>
        </div>
      </div>
    </div>
  );
};
