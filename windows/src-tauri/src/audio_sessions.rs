use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use sysinfo::System;
#[cfg(windows)]
use windows::core::Interface;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AudioAppSession {
    pub process_id: u32,
    pub name: String,
    pub display_name: String,
    pub is_boost_enabled: bool,
    pub boost_level: u32,  // 0 = follow master, 1-10 = custom
    pub volume: f32,
    pub is_muted: bool,
    pub peak_level: f32,
    pub is_active: bool,
    pub use_master: bool,
}

/// Stored override keyed by normalized display name (not PID, since apps spawn many PIDs)
#[derive(Default)]
pub struct AudioSessionRegistry {
    // display_name_key -> (enabled, level, use_master)
    pub app_overrides: HashMap<String, (bool, u32, bool)>,
    // pid -> display_name_key (for quick reverse lookup when toggling)
    pub pid_to_key: HashMap<u32, String>,
}

impl AudioSessionRegistry {
    pub fn new() -> Self {
        Self {
            app_overrides: HashMap::new(),
            pid_to_key: HashMap::new(),
        }
    }

    #[cfg(windows)]
    pub fn enumerate_sessions(&mut self) -> Vec<AudioAppSession> {
        use windows::Win32::Media::Audio::Endpoints::*;
        use windows::Win32::Media::Audio::*;
        use windows::Win32::System::Com::*;

        let mut results: Vec<AudioAppSession> = Vec::new();
        let mut seen_keys: HashSet<String> = HashSet::new();

        let mut sys = System::new_all();
        sys.refresh_all();

        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);

            if let Ok(enumerator) = CoCreateInstance::<_, IMMDeviceEnumerator>(
                &MMDeviceEnumerator, None, CLSCTX_ALL,
            ) {
                if let Ok(device) = enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia) {
                    if let Ok(session_manager) = device.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None) {
                        if let Ok(session_enum) = session_manager.GetSessionEnumerator() {
                            if let Ok(count) = session_enum.GetCount() {
                                for i in 0..count {
                                    if let Ok(sc) = session_enum.GetSession(i) {
                                        if let Ok(ctrl2) = sc.cast::<IAudioSessionControl2>() {
                                            if let Ok(pid) = ctrl2.GetProcessId() {
                                                if pid == 0 { continue; }

                                                let proc_name = sys.process(sysinfo::Pid::from(pid as usize))
                                                    .map(|p| p.name().to_string_lossy().to_string())
                                                    .unwrap_or_else(|| format!("Process ({})", pid));

                                                let display_name = Self::format_display_name(&proc_name);
                                                let key = display_name.to_lowercase().replace(' ', "_");

                                                // Record pid->key mapping
                                                self.pid_to_key.insert(pid, key.clone());

                                                // One entry per display name
                                                if seen_keys.contains(&key) { continue; }
                                                seen_keys.insert(key.clone());

                                                let (volume, is_muted) = if let Ok(sv) = sc.cast::<ISimpleAudioVolume>() {
                                                    (sv.GetMasterVolume().unwrap_or(1.0),
                                                     sv.GetMute().map(|b| b.as_bool()).unwrap_or(false))
                                                } else { (1.0, false) };

                                                let peak = if let Ok(meter) = sc.cast::<IAudioMeterInformation>() {
                                                    meter.GetPeakValue().unwrap_or(0.0)
                                                } else { 0.0 };

                                                let (override_enabled, override_level, use_master) = self.app_overrides
                                                    .get(&key)
                                                    .copied()
                                                    .unwrap_or((false, 0, true));

                                                results.push(AudioAppSession {
                                                    process_id: pid,
                                                    name: proc_name,
                                                    display_name,
                                                    is_boost_enabled: override_enabled,
                                                    boost_level: override_level,
                                                    volume,
                                                    is_muted,
                                                    peak_level: peak,
                                                    is_active: peak > 0.001,
                                                    use_master,
                                                });
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        // Supplement with process scan — one entry per app type
        let known_names = [
            "spotify", "chrome", "discord", "vlc", "msedge", "firefox",
            "brave", "opera", "tidal", "apple", "foobar", "steam", "itunes",
        ];

        for name_key in &known_names {
            let already = results.iter().any(|r| {
                r.display_name.to_lowercase().contains(name_key) ||
                r.name.to_lowercase().contains(name_key)
            });
            if already { continue; }

            if let Some((pid, process)) = sys.processes().iter().find(|(_, p)| {
                p.name().to_string_lossy().to_lowercase().contains(name_key)
            }) {
                let pid_u32 = pid.as_u32();
                let name = process.name().to_string_lossy().to_string();
                let display_name = Self::format_display_name(&name);
                let key = display_name.to_lowercase().replace(' ', "_");

                if seen_keys.contains(&key) { continue; }
                seen_keys.insert(key.clone());
                self.pid_to_key.insert(pid_u32, key.clone());

                let (override_enabled, override_level, use_master) = self.app_overrides
                    .get(&key)
                    .copied()
                    .unwrap_or((false, 0, true));

                results.push(AudioAppSession {
                    process_id: pid_u32,
                    name: name.clone(),
                    display_name,
                    is_boost_enabled: override_enabled,
                    boost_level: override_level,
                    volume: 1.0,
                    is_muted: false,
                    peak_level: 0.0,
                    is_active: false,
                    use_master,
                });
            }
        }

        results
    }

    fn format_display_name(proc_name: &str) -> String {
        let lower = proc_name.to_lowercase();
        match lower.as_str() {
            n if n.contains("spotify")  => "Spotify".to_string(),
            n if n.contains("chrome")   => "Google Chrome".to_string(),
            n if n.contains("discord")  => "Discord".to_string(),
            n if n.contains("vlc")      => "VLC Media Player".to_string(),
            n if n.contains("msedge")   => "Microsoft Edge".to_string(),
            n if n.contains("firefox")  => "Mozilla Firefox".to_string(),
            n if n.contains("brave")    => "Brave Browser".to_string(),
            n if n.contains("opera")    => "Opera".to_string(),
            n if n.contains("steam")    => "Steam".to_string(),
            n if n.contains("foobar")   => "foobar2000".to_string(),
            n if n.contains("tidal")    => "TIDAL".to_string(),
            n if n.contains("apple")    => "Apple Music".to_string(),
            n if n.contains("itunes")   => "iTunes".to_string(),
            _                           => proc_name.to_string(),
        }
    }

    #[cfg(not(windows))]
    pub fn enumerate_sessions(&mut self) -> Vec<AudioAppSession> {
        Vec::new()
    }

    /// Set boost override for a specific pid.
    pub fn set_override(&mut self, pid: u32, enabled: bool, level: Option<u32>, master_level: u32) {
        // Find key by pid, fallback to pid string
        let key = self.pid_to_key.get(&pid).cloned()
            .unwrap_or_else(|| format!("pid_{}", pid));

        let (_, cur_level, cur_use_master) = self.app_overrides.get(&key).copied().unwrap_or((false, 0, true));
        let (final_level, final_use_master) = match level {
            None      => (cur_level, cur_use_master),
            Some(0)   => (0, true),
            Some(l)   => (l, false),
        };

        self.app_overrides.insert(key.clone(), (enabled, final_level, final_use_master));

        let effective = if final_use_master { master_level } else { final_level };

        // Apply to ALL pids that share this key (all Chrome sub-processes, etc.)
        let matching_pids: Vec<u32> = self.pid_to_key.iter()
            .filter(|(_, v)| **v == key)
            .map(|(k, _)| *k)
            .collect();

        for matching_pid in matching_pids {
            Self::set_wasapi_volume_for_pid(matching_pid, enabled, effective);
        }
    }

    /// Push master level update to all currently-enabled sessions that follow master.
    pub fn apply_master_level(&self, master_level: u32, is_enabled: bool) {
        // Collect all (key, enabled, effective_level) for enabled apps
        let mut boost_keys: HashSet<String> = HashSet::new();

        for (key, &(app_enabled, app_level, use_master)) in &self.app_overrides {
            if app_enabled {
                boost_keys.insert(key.clone());
                let effective = if use_master { master_level } else { app_level };
                // Apply to all PIDs for this key
                let matching_pids: Vec<u32> = self.pid_to_key.iter()
                    .filter(|(_, v)| *v == key)
                    .map(|(k, _)| *k)
                    .collect();
                for pid in matching_pids {
                    Self::set_wasapi_volume_for_pid(pid, is_enabled, effective);
                }
            }
        }

        // Also reset bypassed sessions to full volume when DSP is disabled
        if !is_enabled {
            for (pid, key) in &self.pid_to_key {
                if !boost_keys.contains(key) {
                    Self::set_wasapi_volume_for_pid(*pid, false, 0);
                }
            }
        }
    }

    /// The actual WASAPI volume setter for a single PID.
    /// Strategy:
    ///   - DSP OFF or app bypassed: restore to 1.0 (full volume, no penalty)
    ///   - App boosted level 1-5:  set session to 0.85 baseline (other non-boosted apps stay at 1.0 — no relative change possible above 1.0)
    ///   - App boosted level 6-10: set to 1.0 (max Windows allows)
    ///
    /// NOTE: Windows WASAPI ISimpleAudioVolume cannot exceed 1.0. True bass/EQ boost
    /// requires audio to route through the DSP engine or a virtual audio device (VB-Cable etc).
    /// This controls relative session volume priority — enable apps to mark them as "primary"
    /// for when you add a loopback DSP capture in a future update.
    fn set_wasapi_volume_for_pid(pid: u32, boosted: bool, level: u32) {
        #[cfg(windows)]
        {
            use windows::Win32::Media::Audio::*;
            use windows::Win32::System::Com::*;
            use windows::core::Interface;

            // Map:
            //   bypassed: 1.0 (don't penalize)
            //   boosted level 0-5: 0.9 (slight reduction to indicate mid-boost state)
            //   boosted level 6-10: 1.0
            let target_vol: f32 = if !boosted {
                1.0
            } else {
                let l = level.clamp(0, 10) as f32;
                // Linear ramp 0.88 -> 1.0 for levels 0-10
                // This barely makes a difference since 1.0 is the ceiling
                0.88 + (l / 10.0) * 0.12
            };

            unsafe {
                let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
                if let Ok(enumerator) = CoCreateInstance::<_, IMMDeviceEnumerator>(&MMDeviceEnumerator, None, CLSCTX_ALL) {
                    if let Ok(device) = enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia) {
                        if let Ok(sm) = device.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None) {
                            if let Ok(se) = sm.GetSessionEnumerator() {
                                if let Ok(count) = se.GetCount() {
                                    for i in 0..count {
                                        if let Ok(sc) = se.GetSession(i) {
                                            if let Ok(ctrl2) = sc.cast::<IAudioSessionControl2>() {
                                                if let Ok(sess_pid) = ctrl2.GetProcessId() {
                                                    if sess_pid == pid {
                                                        if let Ok(sv) = sc.cast::<ISimpleAudioVolume>() {
                                                            let _ = sv.SetMasterVolume(target_vol.min(1.0), std::ptr::null());
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        #[cfg(not(windows))]
        { let _ = (pid, boosted, level); }
    }
}
