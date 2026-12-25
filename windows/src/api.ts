import { invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";

export interface Settings {
  enabled: boolean;
  /** Bass boost, 0 to 10. */
  level: number;
  earbreak: boolean;
  /** Gain in dB for each of EQ_LABELS. */
  bands: number[];
}

export interface Snapshot {
  settings: Settings;
  engine_installed: boolean;
  engine_connected: boolean;
  preamp_db: number;
  /** Gain in dB, log-spaced from 20 Hz to 20 kHz. */
  curve: number[];
}

export interface Metrics {
  peak_dbfs: number;
  rms_dbfs: number;
  bass_share: number;
  bass_level: number;
  correlation: number | null;
  spectrum: number[];
  signal: boolean;
}

export const EQ_LABELS = ["31", "62", "125", "250", "500", "1k", "2k", "4k", "8k", "16k"];
export const EQ_LIMIT_DB = 12;
export const SPECTRUM_BANDS = 24;

export const SILENCE: Metrics = {
  peak_dbfs: -96,
  rms_dbfs: -96,
  bass_share: 0,
  bass_level: 0,
  correlation: null,
  spectrum: Array(SPECTRUM_BANDS).fill(0),
  signal: false,
};

export const ENGINE_URL = "https://sourceforge.net/projects/equalizerapo/";

export const getSnapshot = () => invoke<Snapshot>("get_snapshot");
export const applySettings = (settings: Settings) =>
  invoke<Snapshot>("apply_settings", { settings });
export const disconnectEngine = () => invoke<Snapshot>("disconnect_engine");
export const getMetrics = () => invoke<Metrics>("get_metrics");
export const openEnginePage = () => openUrl(ENGINE_URL);
