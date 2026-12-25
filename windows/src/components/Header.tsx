import React from 'react';
import { Power, Maximize2 } from 'lucide-react';

interface HeaderProps {
  isEnabled: boolean;
  isEarbreak: boolean;
  onTogglePower: () => void;
  onToggleImmersive: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  isEnabled,
  isEarbreak,
  onTogglePower,
  onToggleImmersive,
}) => {
  return (
    <header className="floating-topbar">
      {/* Brand title */}
      <div className="brand-text">
        <span className="brand-primary">OpenBass</span>
        <span className="brand-sub">Desktop</span>
      </div>

      <div className="topbar-spacer" />

      {/* Floating action icons */}
      <div className="topbar-actions">
        {/* Fullscreen visualizer */}
        <button
          className="icon-btn"
          onClick={onToggleImmersive}
          title="Fullscreen Visualizer"
        >
          <Maximize2 size={14} />
        </button>

        {/* Master Power Toggle */}
        <button
          className={`icon-btn ${isEnabled ? (isEarbreak ? 'danger-on' : 'on') : ''}`}
          onClick={onTogglePower}
          title={isEnabled ? 'Disable Audio DSP' : 'Enable Audio DSP'}
        >
          <Power size={14} />
        </button>
      </div>
    </header>
  );
};
