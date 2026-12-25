import React, { useState } from 'react';
import { AppWindow, Search, RefreshCw, Check, X, ChevronDown, Volume2, Link } from 'lucide-react';

export interface AudioAppSession {
  process_id: number;
  name: string;
  display_name: string;
  is_boost_enabled: boolean;
  boost_level: number;  // 0 = follow master, 1-10 = custom
  volume: number;
  is_muted: boolean;
  peak_level: number;
  is_active: boolean;
  use_master: boolean;
}

interface Props {
  sessions: AudioAppSession[];
  masterLevel: number;
  onRefresh: () => void;
  onToggleAppBoost: (pid: number, enabled: boolean, level?: number) => void;
}

export const AppBoosterCard: React.FC<Props> = ({ sessions, masterLevel, onRefresh, onToggleAppBoost }) => {
  const [search, setSearch]     = useState('');
  const [expanded, setExpanded] = useState<number | null>(null);

  const filtered = sessions.filter(s =>
    s.display_name.toLowerCase().includes(search.toLowerCase()) ||
    s.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Header row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-1)' }}>Per-App Audio Routing</div>
          <div style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 2 }}>
            Enable or bypass bass boost per application
          </div>
        </div>
        <button onClick={onRefresh} className="icon-btn" title="Refresh Windows Audio Sessions">
          <RefreshCw size={14} />
        </button>
      </div>

      {/* Search Bar */}
      <div className="search-wrap">
        <Search size={14} className="search-icon" />
        <input
          type="text"
          className="search-input"
          placeholder="Filter apps (Spotify, Chrome, Discord…)"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      {/* Master Level indicator */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '10px 14px',
        background: 'rgba(0,207,255,0.04)',
        border: '1px solid rgba(0,207,255,0.12)',
        borderRadius: 10,
      }}>
        <Link size={13} style={{ color: 'var(--cyan)', flexShrink: 0 }} />
        <div style={{ fontSize: 11, color: 'var(--text-2)', lineHeight: 1.5 }}>
          Master level is <strong style={{ color: 'var(--cyan)' }}>{masterLevel}/10</strong>. Apps set to <strong style={{ color: 'var(--text-1)' }}>Follow Master</strong> will use this level. Set a custom level to override.
        </div>
      </div>

      {/* App List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {filtered.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '36px 0', color: 'var(--text-3)', fontSize: 12 }}>
            <AppWindow size={28} style={{ margin: '0 auto 8px', opacity: 0.3 }} />
            <p>No audio sessions found.</p>
            <p style={{ marginTop: 4, fontSize: 11 }}>Play audio in any app and hit refresh.</p>
          </div>
        ) : filtered.map(app => {
          const isOpen = expanded === app.process_id;
          // Display level: 0 means follow master
          const effectiveLevel = app.use_master ? masterLevel : app.boost_level;

          return (
            <div
              key={app.process_id}
              className={`app-card-wrapper ${app.is_boost_enabled ? 'boosted' : ''} ${isOpen ? 'expanded' : ''}`}
            >
              {/* Main App Row */}
              <div className="app-row-main">
                <div className="app-icon-wrap">
                  <AppWindow size={16} />
                </div>

                <div className="app-info">
                  <div className="app-name-row">
                    <span className="app-name">{app.display_name}</span>
                    {app.use_master && app.is_boost_enabled && (
                      <span style={{
                        fontSize: 9, fontWeight: 700, fontFamily: 'var(--mono)',
                        color: 'var(--cyan)', opacity: 0.7, letterSpacing: 0.5,
                        textTransform: 'uppercase',
                      }}>MASTER</span>
                    )}
                  </div>
                  <div className="vu-bar">
                    <div
                      className="vu-fill"
                      style={{ width: `${Math.max(4, Math.min(100, app.peak_level * 100))}%` }}
                    />
                  </div>
                </div>

                <button
                  className={`toggle-btn ${app.is_boost_enabled ? 'on' : ''}`}
                  onClick={() => onToggleAppBoost(app.process_id, !app.is_boost_enabled)}
                >
                  {app.is_boost_enabled ? <Check size={11} /> : <X size={11} />}
                  {app.is_boost_enabled ? `On (${effectiveLevel}/10)` : 'Bypassed'}
                </button>

                <button
                  className="icon-btn"
                  style={{ width: 32, height: 32 }}
                  onClick={() => setExpanded(isOpen ? null : app.process_id)}
                  title="Adjust application boost level"
                >
                  <ChevronDown size={13} style={{ transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }} />
                </button>
              </div>

              {/* Connected Dropdown */}
              {isOpen && (
                <div className="app-row-dropdown">
                  <div className="slider-label" style={{ marginBottom: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Volume2 size={12} style={{ color: 'var(--cyan)' }} />
                      <span style={{ fontSize: 12, color: 'var(--text-2)', fontWeight: 500 }}>
                        Boost Level for {app.display_name}
                      </span>
                    </div>
                    <span style={{ color: 'var(--cyan)', fontWeight: 700, fontFamily: 'var(--mono)' }}>
                      {app.use_master ? `↑ Master (${masterLevel}/10)` : `${app.boost_level}/10`}
                    </span>
                  </div>

                  {/* Follow master toggle */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                    <span style={{ fontSize: 11, color: 'var(--text-3)' }}>Follow Master Level</span>
                    <button
                      className={`switch ${app.use_master ? 'on' : ''}`}
                      onClick={() => {
                        if (app.use_master) {
                          // Switch to custom — default to current master level
                          onToggleAppBoost(app.process_id, app.is_boost_enabled, masterLevel);
                        } else {
                          // Switch to master (level 0)
                          onToggleAppBoost(app.process_id, app.is_boost_enabled, 0);
                        }
                      }}
                    />
                  </div>

                  {!app.use_master && (
                    <input
                      type="range"
                      min={1}
                      max={10}
                      step={1}
                      value={app.boost_level || 1}
                      onChange={e => onToggleAppBoost(app.process_id, app.is_boost_enabled, Number(e.target.value))}
                    />
                  )}
                  {app.use_master && (
                    <div style={{
                      height: 6, borderRadius: 99, background: 'rgba(255,255,255,0.07)',
                      position: 'relative', overflow: 'hidden',
                    }}>
                      <div style={{
                        position: 'absolute', left: 0, top: 0, bottom: 0,
                        width: `${(masterLevel / 10) * 100}%`,
                        background: 'linear-gradient(90deg, var(--cyan), rgba(0,207,255,0.5))',
                        borderRadius: 99,
                        transition: 'width 0.3s ease',
                      }} />
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
