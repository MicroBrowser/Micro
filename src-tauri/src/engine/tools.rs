use super::layout::tab_label;
use tauri::{Manager, Webview};

#[derive(Default, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Options {
    darken: bool,
    #[serde(default)]
    pub warmth: u8,
    #[serde(default)]
    pub ask_many: bool,
    #[serde(default)]
    pub ask_last: bool,
    #[serde(default)]
    pub adjacent_tabs: bool,
    #[serde(default)]
    pub share_playing: bool,
    pub strict: bool,
    #[serde(default)]
    pub reading_progress: bool,
    #[serde(default)]
    site_darkening: std::collections::HashMap<String, Override>,
    #[serde(default)]
    pub block_notifications: bool,
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "lowercase")]
enum Override {
    Force,
    Site,
}

#[derive(Clone, Copy, Default, PartialEq, Eq, Debug)]
pub enum Mode {
    #[default]
    Site,
    Auto,
    Force,
    Docs,
}

impl Options {
    pub fn mode(&self, url: &tauri::Url) -> Mode {
        if !matches!(url.scheme(), "http" | "https") {
            return Mode::Site;
        }
        if self.site_darkening.is_empty() {
            return if self.darken { Mode::Auto } else { Mode::Site };
        }
        match self.site_darkening.get(&url.origin().ascii_serialization()) {
            Some(Override::Site) => Mode::Site,
            Some(Override::Force)
                if url.host_str() == Some("docs.google.com")
                    && url.path().starts_with("/document/") =>
            {
                Mode::Docs
            }
            Some(Override::Force) => Mode::Force,
            None if self.darken => Mode::Auto,
            None => Mode::Site,
        }
    }
}

#[cfg(windows)]
pub fn apply(view: &Webview, strict: bool) {
    use webview2_com::Microsoft::Web::WebView2::Win32::*;
    use windows::core::Interface;
    let _ = view.with_webview(move |v| unsafe {
        let Ok(core) = v.controller().CoreWebView2() else {
            return;
        };
        if let Ok(profile) = core
            .cast::<ICoreWebView2_13>()
            .and_then(|p| p.Profile())
            .and_then(|p| p.cast::<ICoreWebView2Profile3>())
        {
            let level = if strict {
                COREWEBVIEW2_TRACKING_PREVENTION_LEVEL_STRICT
            } else {
                COREWEBVIEW2_TRACKING_PREVENTION_LEVEL_BALANCED
            };
            let _ = profile.SetPreferredTrackingPreventionLevel(level);
        }
    });
}
#[cfg(not(windows))]
pub fn apply(_: &Webview, _: bool) {}

#[cfg(windows)]
pub fn theme(
    view: &Webview,
    mode: Mode,
    changed: bool,
    probe: bool,
    repaint: Option<bool>,
    current: std::sync::Weak<std::sync::atomic::AtomicBool>,
) {
    use webview2_com::{
        CallDevToolsProtocolMethodCompletedHandler as Completed, ExecuteScriptCompletedHandler,
        Microsoft::Web::WebView2::Win32::ICoreWebView2,
    };
    use windows::core::{HSTRING, w};

    fn recolor(core: &ICoreWebView2, enabled: bool) {
        unsafe {
            let _ = core.CallDevToolsProtocolMethod(
                w!("Emulation.setAutoDarkModeOverride"),
                if enabled {
                    w!(r#"{"enabled":true}"#)
                } else {
                    w!("{}")
                },
                &Completed::create(Box::new(|result, _| result)),
            );
        }
    }

    let _ = view.with_webview(move |v| unsafe {
        let Ok(core) = v.controller().CoreWebView2() else {
            return;
        };
        if let Some(enabled) = repaint {
            recolor(&core, enabled);
        }
        let page = core.clone();
        let detect = move || {
            if !probe || current.upgrade().is_none() {
                return Ok(());
            }
            let target = page.clone();
            page.ExecuteScript(
                &HSTRING::from(include_str!("needs-darkening.js")),
                &ExecuteScriptCompletedHandler::create(Box::new(move |result, value| {
                    if let Some(active) = current.upgrade() {
                        let enabled = result.is_ok() && value == "true";
                        if active.swap(enabled, std::sync::atomic::Ordering::Relaxed) != enabled {
                            recolor(&target, enabled);
                        }
                    }
                    Ok(())
                })),
            )
        };
        if changed {
            let _ = core.CallDevToolsProtocolMethod(
                w!("Emulation.setEmulatedMedia"),
                if mode == Mode::Site {
                    w!(r#"{"features":[]}"#)
                } else if mode == Mode::Docs {
                    w!(r#"{"features":[{"name":"prefers-color-scheme","value":"light"}]}"#)
                } else {
                    w!(r#"{"features":[{"name":"prefers-color-scheme","value":"dark"}]}"#)
                },
                &Completed::create(Box::new(move |result, _| {
                    result?;
                    detect()
                })),
            );
        } else {
            let _ = detect();
        }
    });
}

pub async fn run(shell: Webview, id: u32, action: String) -> Result<String, String> {
    if shell.label() != "main" {
        return Err("Use the browser toolbar".into());
    }
    let app = shell.app_handle();
    #[cfg(windows)]
    if matches!(action.as_str(), "pauseMedia" | "resumeMedia") {
        let snapshot = super::state::snapshot(app)?;
        if !snapshot.tabs.iter().any(|tab| tab.id == id)
            && (snapshot.tabs.iter().any(|t| t.private) || !super::media::retained(app, id))
        {
            return Err("Tab closed".into());
        }
        let page = app.get_webview(&tab_label(id)).ok_or("Page unavailable")?;
        let script = if action == "pauseMedia" {
            r#"(() => {
                const media = [...document.querySelectorAll('audio,video')].find(m => !m.paused && !m.ended);
                if (!media) return false;
                window[Symbol.for('micro.pausedMedia')] = new WeakRef(media);
                media.pause();
                return true;
            })()"#
        } else {
            r#"(() => {
                const media = window[Symbol.for('micro.pausedMedia')]?.deref();
                if (!media?.isConnected) return false;
                media.play().catch(() => {});
                return true;
            })()"#
        };
        let (tx, mut rx) = tauri::async_runtime::channel(1);
        page.with_webview(move |view| unsafe {
            use webview2_com::ExecuteScriptCompletedHandler;
            use windows::core::HSTRING;
            if let Ok(core) = view.controller().CoreWebView2() {
                let _ = core.ExecuteScript(
                    &HSTRING::from(script),
                    &ExecuteScriptCompletedHandler::create(Box::new(move |result, value| {
                        let _ = tx.try_send(result.is_ok() && value == "true");
                        Ok(())
                    })),
                );
            }
        })
        .map_err(|e| e.to_string())?;
        return if rx.recv().await == Some(true) {
            Ok(String::new())
        } else {
            Err("Open the tab to control this player.".into())
        };
    }
    if super::state::active_id(app) != Some(id)
        && !(action == "inspect" && super::webviews::failed_pages(app)?.contains_key(&id))
    {
        return Err("Tab changed".into());
    }
    let page = app
        .get_webview(&tab_label(id))
        .ok_or("Open a website first")?;
    if matches!(action.as_str(), "hideElements" | "showHidden") {
        let url = page.url().map_err(|e| e.to_string())?;
        if !matches!(url.scheme(), "http" | "https") {
            return Err("Open a website first".into());
        }
        // Only load the picker on demand, in the selected page's own document.
        let script =
            super::runtime_profile::scope(app)
                .hidden
                .picker(id, &url, action == "showHidden")?;
        page.set_focus().map_err(|e| e.to_string())?;
        page.eval(script).map_err(|e| e.to_string())?;
        return Ok(String::new());
    }
    #[cfg(windows)]
    match action.as_str() {
        "inspect" => {
            // Open the active page inspector from Micro's configurable shortcut.
            let (tx, mut rx) = tauri::async_runtime::channel(1);
            page.with_webview(move |v| unsafe {
                let result = v
                    .controller()
                    .CoreWebView2()
                    .and_then(|core| core.OpenDevToolsWindow());
                let _ = tx.try_send(result.map_err(|_| "Could not open Web Inspector"));
            })
            .map_err(|e| e.to_string())?;
            rx.recv().await.ok_or("Tab closed")??;
            return Ok(String::new());
        }
        "capture" => {
            let image = super::search::frames(app, vec![id], 3000)
                .await?
                .remove(&id)
                .ok_or("Could not capture this page")?;
            return Ok(image);
        }
        _ => {}
    }
    Err("Page tool unavailable".into())
}

#[cfg(test)]
mod theme_tests {
    use super::{Mode, Options};

    #[test]
    fn only_forced_docs_editors_use_composited_darkening() {
        let options: Options = serde_json::from_value(serde_json::json!({
            "strict": false, "darken": true,
            "siteDarkening": {"https://docs.google.com":"force"}
        }))
        .unwrap();
        let mode = |url: &str| options.mode(&tauri::Url::parse(url).unwrap());
        assert_eq!(
            mode("https://docs.google.com/document/d/a/edit"),
            Mode::Docs
        );
        assert_eq!(mode("https://docs.google.com/spreadsheets/"), Mode::Force);
        assert_eq!(mode("https://example.com/document/d/a"), Mode::Auto);
    }

    #[test]
    fn overrides_match_exact_origins_and_take_priority_over_global_darkening() {
        let mut options: Options = serde_json::from_value(serde_json::json!({
            "strict": false, "darken": true,
            "siteDarkening": {"https://example.com":"site", "https://local.test":"force"}
        }))
        .unwrap();
        let mode = |options: &Options, url: &str| options.mode(&tauri::Url::parse(url).unwrap());
        assert_eq!(mode(&options, "https://example.com/path"), Mode::Site);
        assert_eq!(mode(&options, "https://example.com:8080"), Mode::Auto);
        assert_eq!(mode(&options, "https://sub.example.com"), Mode::Auto);
        assert_eq!(mode(&options, "about:blank"), Mode::Site);
        options.darken = false;
        assert_eq!(mode(&options, "https://local.test"), Mode::Force);
        assert_eq!(mode(&options, "https://other.test"), Mode::Site);
    }
}
