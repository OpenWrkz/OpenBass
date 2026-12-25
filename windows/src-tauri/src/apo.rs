//! Applies OpenBass settings to everything Windows plays, through Equalizer APO.
//!
//! OpenBass owns one file, `openbass.txt`, in Equalizer APO's config folder and
//! adds a marked `Include` to the user's `config.txt`. Equalizer APO reloads by
//! itself when those files change. Nothing else in the user's config is touched.

use crate::dsp::{filter_chain, preamp_db, FilterKind, Settings};
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

const PROFILE: &str = "openbass.txt";
const INCLUDE: &str = "Include: openbass.txt";
const MARKER: &str = "# Added by OpenBass";

/// The contents of `openbass.txt` for these settings.
pub fn render(settings: &Settings) -> String {
    let mut out = String::from("# Written by OpenBass. Changes made here are overwritten.\r\n");
    let chain = filter_chain(settings);
    if chain.is_empty() {
        out.push_str("# OpenBass is off.\r\n");
        return out;
    }
    out.push_str(&format!("Preamp: {:.1} dB\r\n", preamp_db(&chain)));
    for f in chain {
        let kind = match f.kind {
            FilterKind::LowShelf => "LSC",
            FilterKind::Peak => "PK",
        };
        out.push_str(&format!(
            "Filter: ON {kind} Fc {:.2} Hz Gain {:.1} dB Q {:.3}\r\n",
            f.freq, f.gain_db, f.q
        ));
    }
    out
}

fn is_our_include(line: &str) -> bool {
    line.trim()
        .strip_prefix("Include:")
        .is_some_and(|name| name.trim().eq_ignore_ascii_case(PROFILE))
}

fn has_include(config: &str) -> bool {
    config.trim_start_matches('\u{feff}').lines().any(is_our_include)
}

/// `config.txt` with our include at the top, where no earlier `Device:` or
/// `Channel:` line can limit it. `None` if it is already there.
fn with_include(config: &str) -> Option<String> {
    if has_include(config) {
        return None;
    }
    let (bom, body) = match config.strip_prefix('\u{feff}') {
        Some(rest) => ("\u{feff}", rest),
        None => ("", config),
    };
    Some(format!("{bom}{MARKER}\r\n{INCLUDE}\r\n{body}"))
}

/// `config.txt` without our lines. `None` if they are not there.
fn without_include(config: &str) -> Option<String> {
    if !has_include(config) {
        return None;
    }
    let (bom, body) = match config.strip_prefix('\u{feff}') {
        Some(rest) => ("\u{feff}", rest),
        None => ("", config),
    };
    let kept: String = body
        .split_inclusive('\n')
        .filter(|line| line.trim() != MARKER && !is_our_include(line))
        .collect();
    Some(format!("{bom}{kept}"))
}

/// Replace a file in one step, so Equalizer APO never reads half of it.
fn write_atomic(path: &Path, contents: &[u8]) -> io::Result<()> {
    let temp = path.with_extension("openbass-tmp");
    fs::write(&temp, contents)?;
    fs::rename(&temp, path).inspect_err(|_| {
        let _ = fs::remove_file(&temp);
    })
}

pub struct EqualizerApo {
    config_dir: PathBuf,
}

impl EqualizerApo {
    pub fn at(config_dir: impl Into<PathBuf>) -> Self {
        Self { config_dir: config_dir.into() }
    }

    /// Find an installed copy. Checked on every call, so installing it while
    /// OpenBass is open just works.
    pub fn detect() -> Option<Self> {
        let dir = PathBuf::from(registry_config_path()?);
        dir.is_dir().then(|| Self::at(dir))
    }

    fn profile(&self) -> PathBuf {
        self.config_dir.join(PROFILE)
    }

    fn config(&self) -> PathBuf {
        self.config_dir.join("config.txt")
    }

    /// A missing file counts as empty. Files that are not UTF-8 are refused
    /// rather than rewritten, because that would damage them.
    fn read_config(&self) -> Result<String, String> {
        match fs::read(self.config()) {
            Ok(bytes) => String::from_utf8(bytes).map_err(|_| {
                String::from(
                    "Equalizer APO's config.txt isn't saved as UTF-8, so OpenBass won't edit it. \
                     Open it in Notepad and save it with UTF-8 encoding, then try again."
                )
            }),
            Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(String::new()),
            Err(e) => Err(format!("Couldn't read Equalizer APO's config.txt: {e}")),
        }
    }

    pub fn is_connected(&self) -> bool {
        self.read_config().is_ok_and(|c| has_include(&c))
    }

    /// Write the settings and make sure Equalizer APO loads them.
    pub fn apply(&self, settings: &Settings) -> Result<(), String> {
        let config = self.read_config()?;
        write_atomic(&self.profile(), render(settings).as_bytes())
            .map_err(|e| format!("Couldn't write to Equalizer APO's config folder: {e}"))?;
        if let Some(updated) = with_include(&config) {
            write_atomic(&self.config(), updated.as_bytes())
                .map_err(|e| format!("Couldn't update Equalizer APO's config.txt: {e}"))?;
        }
        Ok(())
    }

    /// Take OpenBass back out of Equalizer APO completely.
    pub fn disconnect(&self) -> Result<(), String> {
        if let Some(updated) = without_include(&self.read_config()?) {
            write_atomic(&self.config(), updated.as_bytes())
                .map_err(|e| format!("Couldn't update Equalizer APO's config.txt: {e}"))?;
        }
        match fs::remove_file(self.profile()) {
            Err(e) if e.kind() != io::ErrorKind::NotFound => {
                Err(format!("Couldn't remove openbass.txt: {e}"))
            }
            _ => Ok(()),
        }
    }
}

#[cfg(windows)]
fn registry_config_path() -> Option<String> {
    use windows::core::w;
    use windows::Win32::System::Registry::{
        RegGetValueW, HKEY_LOCAL_MACHINE, RRF_RT_REG_SZ, RRF_SUBKEY_WOW6464KEY,
    };
    let mut buffer = [0u16; 1024];
    let mut size = std::mem::size_of_val(&buffer) as u32;
    let status = unsafe {
        RegGetValueW(
            HKEY_LOCAL_MACHINE,
            w!("SOFTWARE\\EqualizerAPO"),
            w!("ConfigPath"),
            RRF_RT_REG_SZ | RRF_SUBKEY_WOW6464KEY,
            None,
            Some(buffer.as_mut_ptr().cast()),
            Some(&mut size),
        )
    };
    if status.is_err() {
        return None;
    }
    let end = buffer.iter().position(|&c| c == 0).unwrap_or(buffer.len());
    Some(String::from_utf16_lossy(&buffer[..end])).filter(|s| !s.is_empty())
}

#[cfg(not(windows))]
fn registry_config_path() -> Option<String> {
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    struct TempDir(PathBuf);
    impl TempDir {
        fn new(name: &str) -> Self {
            let dir = std::env::temp_dir().join(format!("openbass-{name}-{}", std::process::id()));
            let _ = fs::remove_dir_all(&dir);
            fs::create_dir_all(&dir).unwrap();
            Self(dir)
        }
    }
    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn on(level: u32) -> Settings {
        Settings { enabled: true, level, ..Default::default() }
    }

    #[test]
    fn renders_equalizer_apo_syntax() {
        let mut s = on(10);
        s.bands[5] = -3.0;
        let text = render(&s);
        assert!(text.contains("Filter: ON LSC Fc 70.00 Hz Gain 12.0 dB Q 0.707\r\n"));
        assert!(text.contains("Filter: ON PK Fc 1000.00 Hz Gain -3.0 dB Q 1.410\r\n"));
        assert!(text.contains("Preamp: -"));
    }

    #[test]
    fn off_writes_no_filters() {
        let text = render(&Settings::default());
        assert!(!text.contains("Filter") && !text.contains("Preamp"));
    }

    #[test]
    fn keeps_the_users_config_and_restores_it_exactly() {
        for original in [
            "Preamp: -6 dB\r\nInclude: example.txt\r\nDevice: Speakers\r\n",
            "\u{feff}Include: peace.txt",
            "",
        ] {
            let dir = TempDir::new("roundtrip");
            let apo = EqualizerApo::at(&dir.0);
            fs::write(apo.config(), original).unwrap();

            apo.apply(&on(5)).unwrap();
            apo.apply(&on(8)).unwrap();
            let config = fs::read_to_string(apo.config()).unwrap();
            assert_eq!(config.matches(INCLUDE).count(), 1);
            assert!(config.ends_with(original.trim_start_matches('\u{feff}')));
            assert!(apo.is_connected());

            apo.disconnect().unwrap();
            assert_eq!(fs::read_to_string(apo.config()).unwrap(), original);
            assert!(!apo.profile().exists() && !apo.is_connected());
        }
    }

    #[test]
    fn works_without_an_existing_config() {
        let dir = TempDir::new("fresh");
        let apo = EqualizerApo::at(&dir.0);
        apo.disconnect().unwrap();
        apo.apply(&on(3)).unwrap();
        assert!(apo.is_connected());
    }

    #[test]
    fn a_commented_out_include_does_not_count() {
        assert!(!has_include("# Include: openbass.txt"));
        assert!(has_include("Preamp: 0 dB\n  Include:  OpenBass.txt"));
    }

    #[test]
    fn refuses_to_rewrite_a_file_it_cannot_read() {
        let dir = TempDir::new("encoding");
        let apo = EqualizerApo::at(&dir.0);
        let latin1 = b"# r\xe9glages\r\nPreamp: -3 dB\r\n";
        fs::write(apo.config(), latin1).unwrap();
        assert!(apo.apply(&on(5)).unwrap_err().contains("UTF-8"));
        assert_eq!(fs::read(apo.config()).unwrap(), latin1);
        assert!(!apo.profile().exists());
    }
}
