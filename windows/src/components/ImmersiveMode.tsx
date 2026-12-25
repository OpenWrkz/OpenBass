import React, { useEffect, useState } from 'react';
import { SubwooferVisualizer } from './SubwooferVisualizer';

interface Props {
  isEnabled: boolean;
  level: number;
  isEarbreak: boolean;
  bassEnergy: number;
  onExit: () => void;
}

export const ImmersiveMode: React.FC<Props> = ({ isEnabled, level, isEarbreak, bassEnergy, onExit }) => {
  const [showHint, setShowHint] = useState(true);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onExit(); };
    window.addEventListener('keydown', onKey);
    const t = setTimeout(() => setShowHint(false), 2500);
    return () => { window.removeEventListener('keydown', onKey); clearTimeout(t); };
  }, [onExit]);

  const statusColor = isEarbreak ? 'var(--red)' : isEnabled ? 'var(--cyan)' : 'var(--text-3)';

  return (
    <div className="immersive-overlay" onClick={onExit}>
      <SubwooferVisualizer
        isEnabled={isEnabled}
        level={level}
        isEarbreak={isEarbreak}
        bassEnergy={bassEnergy}
        size={440}
        interactive={false}
      />

      <div
        className="immersive-label"
        style={{ color: statusColor, marginTop: 28 }}
      >
        {isEarbreak ? 'Earbreak · 15/10' : isEnabled ? `Level ${level} / 10` : 'Bypassed'}
      </div>

      {showHint && (
        <div className="immersive-hint">
          Click anywhere or press Esc to exit
        </div>
      )}
    </div>
  );
};
