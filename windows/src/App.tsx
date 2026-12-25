import React, { useEffect, useState, useCallback } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Activity, AppWindow, BarChart3, Compass, Sliders, AlertTriangle } from 'lucide-react';

import { Header } from './components/Header';
import { SubwooferVisualizer } from './components/SubwooferVisualizer';
import { AppBoosterCard, AudioAppSession } from './components/AppBoosterCard';
import { EqCard } from './components/EqCard';
import { StudioDspCard, CompressorSettings, SpatialSettings } from './components/StudioDspCard';
import { AnalyticsCard } from './components/AnalyticsCard';
import { ImmersiveMode } from './components/ImmersiveMode';
import { OnboardingModal } from './components/OnboardingModal';
import { audioEngine, AudioMetricsData } from './audioEngine';

export type NavTab = 'main' | 'apps' | 'eq' | 'studio' | 'analytics';

interface AppAudioState {
  is_enabled: boolean;
  boost_level: number; // 0 to 10
  is_earbreak: boolean;
  eq: { bands: number[] };
  compressor: CompressorSettings;
  spatial: SpatialSettings;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; Icon: React.ElementType }> = [
  { id: 'main',      label: 'Main',         Icon: Activity    },
  { id: 'apps',      label: 'App Booster',  Icon: AppWindow   },
  { id: 'eq',        label: '10-Band EQ',   Icon: Sliders     },
  { id: 'studio',    label: 'Studio DSP',   Icon: Compass     },
  { id: 'analytics', label: 'Analytics',    Icon: BarChart3   },
];

const STORAGE_KEY = 'openbass_desktop_settings_v1';

const DEFAULT_STATE: AppAudioState = {
  is_enabled: true,
  boost_level: 6,
  is_earbreak: false,
  eq: { bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  compressor: { enabled: true, threshold_db: -6, ratio: 3.5, attack_ms: 15, release_ms: 120, makeup_gain_db: 2 },
  spatial: { enabled: false, width: 1.0 },
};


function loadSavedSettings(): AppAudioState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_STATE,
        ...parsed,
        boost_level: Math.max(0, Math.min(10, parsed.boost_level ?? 6)),
      };
    }
  } catch {
    // Ignore error
  }
  return DEFAULT_STATE;
}

export default function App() {
  const [tab,       setTab]       = useState<NavTab>('main');
  const [immersive, setImmersive] = useState(false);
  const [state,     setState]     = useState<AppAudioState>(loadSavedSettings);
  const [sessions,  setSessions]  = useState<AudioAppSession[]>([]);
  const [showOnboarding, setShowOnboarding] = useState(() => {
    return !localStorage.getItem('openbass_onboarding_seen');
  });

  const [metrics, setMetrics] = useState<AudioMetricsData>({
    rms_level: 0,
    peak_dbfs: -96,
    is_clipping: false,
    spectrum: Array(16).fill(0),
    bass_energy: 0,
    is_earbreak: false,
    stereo_phase: 1.0,
  });

  // Save settings on change
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        is_enabled: state.is_enabled,
        boost_level: state.boost_level,
        eq: state.eq,
        compressor: state.compressor,
        spatial: state.spatial,
      }));
    } catch {
      // Ignore error
    }
  }, [state]);

  /* ── Safe Tauri Invocation ── */
  const invoke_safe = useCallback(async <T,>(cmd: string, args?: Record<string, unknown>): Promise<T | null> => {
    try { return await invoke<T>(cmd, args); } catch { return null; }
  }, []);

  /* ── Initial Load & Real-Time Telemetry ── */
  useEffect(() => {
    // Sync loaded settings to audio engine
    audioEngine.setPower(state.is_enabled);
    audioEngine.setBoostLevel(state.boost_level);
    audioEngine.setCompressor(state.compressor);
    audioEngine.setSpatial(state.spatial);
    state.eq.bands.forEach((g, i) => audioEngine.setEqBand(i, g));

    (async () => {
      const list = await invoke_safe<AudioAppSession[]>('get_active_audio_sessions');
      if (list) {
        setSessions(list.map(x => ({
          ...x,
          boost_level: x.boost_level > 10 ? Math.round(x.boost_level / 100) : x.boost_level,
          use_master: x.use_master ?? (x.boost_level === 0),
        })));
      }
    })();

    // Real-Time Audio Loopback Telemetry Loop
    let rafId: number;
    let lastPoll = 0;
    const pollTelemetry = async (timestamp: number) => {
      if (timestamp - lastPoll >= 28) {
        lastPoll = timestamp;
        const nativeMetrics = await invoke_safe<AudioMetricsData>('get_realtime_metrics');
        if (nativeMetrics) {
          setMetrics(nativeMetrics);
        } else {
          setMetrics(audioEngine.getRealtimeMetrics());
        }
      }
      rafId = requestAnimationFrame(pollTelemetry);
    };
    rafId = requestAnimationFrame(pollTelemetry);

    // Refresh Windows Core Audio Sessions every 3.5s
    const sessionInterval = setInterval(async () => {
      const list = await invoke_safe<AudioAppSession[]>('get_active_audio_sessions');
      if (list) {
        setSessions(list.map(x => ({
          ...x,
          boost_level: x.boost_level > 10 ? Math.round(x.boost_level / 100) : x.boost_level,
          use_master: x.use_master ?? (x.boost_level === 0),
        })));
      }
    }, 3500);

    return () => {
      cancelAnimationFrame(rafId);
      clearInterval(sessionInterval);
    };
  }, [invoke_safe]);

  /* ── DSP Actions ── */

  const setPower = (enabled: boolean) => {
    audioEngine.setPower(enabled);
    invoke_safe('set_boost_enabled', { enabled });
    setState(p => ({
      ...p,
      is_enabled: enabled,
      is_earbreak: enabled ? p.is_earbreak : false,
      // Strictly maintain user's existing boost_level (do not reset to anything)
    }));
  };

  const setLevel = (level: number) => {
    const clamped = Math.max(0, Math.min(10, level));
    audioEngine.setBoostLevel(clamped);
    invoke_safe('set_boost_level', { level: clamped });
    setState(p => ({
      ...p,
      boost_level: clamped,
      is_earbreak: false,
    }));
    // Update session display to reflect new master level
    setSessions(prev => prev.map(s =>
      s.use_master ? { ...s, boost_level: clamped } : s
    ));
  };

  const toggleEarbreak = () => {
    const next = !state.is_earbreak;
    audioEngine.setEarbreak(next);
    invoke_safe('set_earbreak_mode', { enabled: next });
    setState(p => ({
      ...p,
      is_earbreak: next,
      boost_level: next ? 15 : (p.boost_level === 15 ? 6 : p.boost_level),
      is_enabled: true,
    }));
  };

  const setBand = (index: number, gainDb: number) => {
    audioEngine.setEqBand(index, gainDb);
    invoke_safe('set_eq_band', { bandIndex: index, gainDb });
    setState(p => {
      const bands = [...p.eq.bands];
      bands[index] = gainDb;
      return { ...p, eq: { bands } };
    });
  };

  const setPreset = (name: string) => {
    const gains = audioEngine.setEqPreset(name);
    invoke_safe('set_eq_preset', { presetName: name });
    setState(p => ({ ...p, eq: { bands: [...gains] } }));
  };

  const resetEq = () => {
    setPreset('Flat');
  };

  const setCompressor = (compressor: CompressorSettings) => {
    audioEngine.setCompressor(compressor);
    invoke_safe('set_compressor', { settings: compressor });
    setState(p => ({ ...p, compressor }));
  };

  const resetCompressor = () => {
    const defaults: CompressorSettings = {
      enabled: true,
      threshold_db: -6,
      ratio: 3.5,
      attack_ms: 15,
      release_ms: 120,
      makeup_gain_db: 2,
    };
    setCompressor(defaults);
  };

  const setSpatial = (spatial: SpatialSettings) => {
    audioEngine.setSpatial(spatial);
    invoke_safe('set_spatial', { settings: spatial });
    setState(p => ({ ...p, spatial }));
  };

  const resetSpatial = () => {
    setSpatial({ enabled: true, width: 1.0 });
  };

  const setAppBoost = (pid: number, enabled: boolean, level?: number) => {
    // level undefined or 0 = follow master
    const useMaster = level === undefined || level === 0;
    const lvl = useMaster ? 0 : (level ?? 0);
    invoke_safe('set_app_boost', { processId: pid, enabled, level: lvl });
    setSessions(p => p.map(s =>
      s.process_id === pid
        ? { ...s, is_boost_enabled: enabled, boost_level: lvl, use_master: useMaster }
        : s
    ));
  };

  const refreshSessions = async () => {
    const list = await invoke_safe<AudioAppSession[]>('get_active_audio_sessions');
    if (list && list.length > 0) {
      setSessions(list.map(x => ({ ...x, boost_level: x.boost_level > 10 ? Math.round(x.boost_level / 100) : x.boost_level })));
    }
  };

  const displayLevelNumber = state.is_earbreak ? '15' : String(state.boost_level);
  const displayLevelColor  = state.is_earbreak ? 'red' : state.is_enabled ? 'cyan' : 'dim';

  return (
    <>
      {immersive && (
        <ImmersiveMode
          isEnabled={state.is_enabled}
          level={state.boost_level}
          isEarbreak={state.is_earbreak}
          bassEnergy={metrics.bass_energy}
          onExit={() => setImmersive(false)}
        />
      )}

      {showOnboarding && (
        <OnboardingModal onClose={() => {
          setShowOnboarding(false);
          localStorage.setItem('openbass_onboarding_seen', '1');
        }} />
      )}

      <div className="app-shell">
        {/* ── Minimal Floating Topbar ── */}
        <Header
          isEnabled={state.is_enabled}
          isEarbreak={state.is_earbreak}
          onTogglePower={() => setPower(!state.is_enabled)}
          onToggleImmersive={() => setImmersive(true)}
        />

        {/* ── Sleek Sidebar ── */}
        <nav className="sidebar">
          {NAV_ITEMS.map(({ id, label, Icon }) => (
            <button
              key={id}
              className={`nav-item ${tab === id ? 'active' : ''}`}
              onClick={() => setTab(id)}
            >
              <Icon size={16} />
              <span className="nav-label">{label}</span>
            </button>
          ))}
        </nav>

        {/* ── Main View Content ── */}
        <main className="main-content">

          {/* ════ MAIN / HOME ════ */}
          {tab === 'main' && (
            <div className="main-view">
              {/* Left Subwoofer Visualizer */}
              <div className="visualizer-panel">
                <SubwooferVisualizer
                  isEnabled={state.is_enabled}
                  level={state.boost_level}
                  isEarbreak={state.is_earbreak}
                  bassEnergy={metrics.bass_energy}
                  size={320}
                  onClick={() => setPower(!state.is_enabled)}
                  interactive
                />
                <span style={{ fontSize: 11, color: 'var(--text-3)' }}>
                  Click subwoofer to toggle DSP power
                </span>
              </div>

              {/* Right Controls */}
              <div className="controls-panel">
                <div className="card">
                  <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 20 }}>
                    <div className="level-display">
                      <span className={`level-number ${displayLevelColor}`}>{displayLevelNumber}</span>
                      <span className="level-denom">/10</span>
                    </div>
                    <span style={{ fontSize: 11, color: 'var(--text-3)', fontFamily: 'var(--mono)' }}>
                      {state.is_earbreak ? 'EARBREAK OVERDRIVE' : state.is_enabled ? 'DSP ON' : 'DSP BYPASSED'}
                    </span>
                  </div>

                  {/* Boost Slider (0 to 10) */}
                  <div className="boost-section">
                    <div className="boost-label-row">
                      <span className="boost-label">Bass Boost Level</span>
                      <span className="boost-value">{state.boost_level} / 10</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={10}
                      step={0.5}
                      value={state.is_earbreak ? 10 : state.boost_level}
                      disabled={!state.is_enabled || state.is_earbreak}
                      className={state.is_earbreak ? 'red-thumb' : ''}
                      onChange={e => setLevel(Number(e.target.value))}
                    />
                  </div>
                </div>

                {/* Earbreak Button (No Glow / Clean Solid State) */}
                <button
                  className={`earbreak-btn ${state.is_earbreak ? 'active' : ''}`}
                  onClick={toggleEarbreak}
                >
                  {state.is_earbreak ? 'Earbreak Active — Click to Deactivate' : 'Earbreak'}
                </button>

                {/* Health & Safety Advisory */}
                <div className="warning-box">
                  <AlertTriangle size={14} className="warning-icon" />
                  <div>
                    <div className="warning-title">Hearing Safety Advisory</div>
                    <div className="warning-text">
                      Levels 8–10 and Earbreak at high volume can cause permanent hearing loss (NIHL)
                      and acoustic trauma. Keep master volume moderate.
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ════ PER-APP ROUTING ════ */}
          {tab === 'apps' && (
            <div className="card" style={{ flex: 1 }}>
              <AppBoosterCard
                sessions={sessions}
                masterLevel={state.boost_level}
                onRefresh={refreshSessions}
                onToggleAppBoost={setAppBoost}
              />
            </div>
          )}

          {/* ════ 10-BAND EQ ════ */}
          {tab === 'eq' && (
            <div className="card" style={{ flex: 1 }}>
              <EqCard
                bands={state.eq.bands}
                onBandChange={setBand}
                onPresetSelect={setPreset}
                onReset={resetEq}
              />
            </div>
          )}

          {/* ════ STUDIO DSP ════ */}
          {tab === 'studio' && (
            <div className="card" style={{ flex: 1 }}>
              <StudioDspCard
                compressor={state.compressor}
                spatial={state.spatial}
                onCompressorChange={setCompressor}
                onSpatialChange={setSpatial}
                onResetCompressor={resetCompressor}
                onResetSpatial={resetSpatial}
              />
            </div>
          )}

          {/* ════ REAL-TIME ANALYTICS ════ */}
          {tab === 'analytics' && (
            <div className="card" style={{ flex: 1 }}>
              <AnalyticsCard metrics={metrics} level={state.boost_level} isEnabled={state.is_enabled} isEarbreak={state.is_earbreak} />
            </div>
          )}

        </main>
      </div>
    </>
  );
}
