//! Keep a small working set without evicting pages that cannot be replayed.
use super::super::{
    downloads,
    layout::tab_label,
    snapshot,
    state::{self, TabState},
    webviews,
};
use super::{Activity, excluded, memory::Pressure};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager};
pub const LIMIT: usize = 64;
struct Limits {
    live: usize,
    warm: usize,
    heavy_bytes: u64,
    heavy_seconds: u64,
}

impl Limits {
    fn new(mode: &str, pressure: Pressure) -> Self {
        let (live, warm, mib, seconds) = match mode {
            "memory" => (12, 2, 160, 60),
            "speed" => (28, 10, 512, 600),
            _ => (24, 2, 256, 180),
        };
        let (live, warm, heavy_seconds) = match pressure {
            Pressure::Normal => (live, warm, seconds),
            Pressure::Warning => (live.min(12), warm.min(2), seconds.min(120)),
            Pressure::Critical => (4, 0, 0),
        };
        Self {
            live,
            warm,
            heavy_bytes: mib << 20,
            heavy_seconds,
        }
    }

    fn due(&self, level: Pressure, rank: usize, seconds: u64, idle: u64, bytes: u64) -> bool {
        let deadline = if level == Pressure::Warning {
            seconds.min(120)
        } else {
            seconds
        };
        level == Pressure::Critical
            || (rank >= self.warm && idle >= deadline)
            || (rank > 0 && bytes >= self.heavy_bytes && idle >= self.heavy_seconds)
    }
}

fn live(app: &AppHandle) -> usize {
    app.webviews()
        .keys()
        .filter(|n| n.starts_with("tab-"))
        .count()
}

// Limit renderer recovery to one verified navigation per minute.
pub fn watch(
    app: &AppHandle,
    id: u32,
    core: &webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2,
) -> windows::core::Result<()> {
    use super::super::ShellEmitter;
    use webview2_com::{Microsoft::Web::WebView2::Win32::*, ProcessFailedEventHandler};
    let owner = app.clone();
    let mut last: Option<Instant> = None;
    let mut warned: Option<Instant> = None;
    unsafe {
        let mut token = 0;
        core.add_ProcessFailed(
            &ProcessFailedEventHandler::create(Box::new(move |sender, args| {
                let (Some(sender), Some(args)) = (sender, args) else {
                    return Ok(());
                };
                let mut kind = COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED;
                args.ProcessFailedKind(&mut kind)?;
                // A busy renderer may recover and still hold unsaved form data.
                if kind == COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_UNRESPONSIVE {
                    if state::active_id(&owner) == Some(id)
                        && warned.is_none_or(|t| t.elapsed().as_secs() >= 30)
                    {
                        warned = Some(Instant::now());
                        let _ = owner.emit_shell("tab-unresponsive", id);
                    }
                    return Ok(());
                }
                if kind == COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED {
                    let safe = snapshot(&owner).is_ok_and(|s| {
                        s.tabs
                            .iter()
                            .any(|t| t.id == id && state::journey::replayable(&owner, id, &t.url))
                    });
                    if safe && last.is_none_or(|t| t.elapsed().as_secs() >= 60) {
                        last = Some(Instant::now());
                        if sender.Reload().is_ok() {
                            return Ok(());
                        }
                    }
                    webviews::mark_failed(&owner, id);
                }
                Ok(())
            })),
            &mut token,
        )
    }
}

pub struct Slot(AppHandle);
impl Drop for Slot {
    fn drop(&mut self) {
        if let Ok(mut t) = self.0.state::<Activity>().0.lock() {
            t.creating -= 1;
        }
    }
}
pub fn admit(app: &AppHandle, id: u32) -> Result<Slot, String> {
    let activity = app.state::<Activity>();
    let mut t = activity.0.lock().map_err(|e| e.to_string())?;
    if live(app) + t.creating >= LIMIT {
        drop(t);
        webviews::mark_failed(app, id);
        return Err("All 64 live pages are in use. Close a page and retry.".into());
    }
    t.creating += 1;
    Ok(Slot(app.clone()))
}

pub fn track_frame(
    app: &AppHandle,
    id: u32,
    core: &webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2,
) {
    use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2_20;
    use windows::core::Interface;
    let (mut pid, mut frame) = (0, 0);
    let Ok(view) = core.cast::<ICoreWebView2_20>() else {
        return;
    };
    unsafe {
        if core.BrowserProcessId(&mut pid).is_err() || view.FrameId(&mut frame).is_err() {
            return;
        }
    }
    if let Ok(mut t) = app.state::<Activity>().0.lock() {
        t.samples.remove(&id);
        t.probes.remove(&id);
        if frame != 0 {
            t.frames.insert(id, (pid, frame));
        }
    }
}

fn priority(urgent: bool, last: Instant, bytes: u64) -> (std::cmp::Reverse<u64>, Instant) {
    (std::cmp::Reverse(if urgent { bytes } else { 0 }), last)
}

pub(crate) fn trim(app: &AppHandle, level: Pressure) -> Result<(), String> {
    let critical = level == Pressure::Critical;
    let count = live(app);
    if count == 0 || downloads::busy(app) {
        return Ok(());
    }
    let state = snapshot(app)?;
    let activity = app.state::<Activity>();
    let mut tracker = activity.0.lock().map_err(|e| e.to_string())?;
    let Some(policy) = tracker.policy.as_ref() else {
        return Ok(());
    };
    if !critical && !policy.enabled {
        return Ok(());
    }
    let mut candidates: Vec<_> = state
        .tabs
        .iter()
        .filter_map(|tab| {
            let id = tab.id;
            let url = tauri::Url::parse(&tab.url).ok()?;
            if tab.private
                || tab.pinned
                || id == state.active_id
                || tracker.visible.contains(&id)
                || tracker.deferred.contains(&id)
                || tracker.pause_only.contains(&id)
                || state.failed.contains(&id)
                || state
                    .navigation
                    .get(&id)
                    .is_some_and(|flags| flags[0] || flags[1])
                || tracker.probes.get(&id).is_some_and(|t| {
                    t.elapsed() < Duration::from_secs(if critical { 30 } else { 300 })
                })
                || excluded(url.host_str()?, &policy.exceptions)
            {
                return None;
            }
            let bytes = tracker.renderer_bytes(id);
            Some((*tracker.last.get(&id)?, tab.clone(), bytes))
        })
        .collect();
    candidates.sort_by_key(|(last, t, _)| std::cmp::Reverse((*last, t.id)));
    let limits = Limits::new(&policy.preference, level);
    let overflow = count.saturating_sub(limits.live);
    let seconds = policy.minutes.clamp(1, 1440) * 60;
    let mut candidates: Vec<_> = candidates
        .into_iter()
        .enumerate()
        .filter_map(|(rank, (last, tab, bytes))| {
            if !limits.due(level, rank, seconds, last.elapsed().as_secs(), bytes)
                && !(overflow > 0 && rank >= limits.warm)
            {
                return None;
            }

            Some((last, tab, bytes))
        })
        .collect();
    // Prefer the oldest page unless pressure or a full working set calls for bytes now.
    let urgent = level != Pressure::Normal || overflow > 0;
    candidates.sort_by_key(|(last, _, bytes)| priority(urgent, *last, *bytes));
    let budget: usize = if overflow > 0 {
        overflow.min(4)
    } else if critical {
        4
    } else {
        3
    };
    let outstanding = tracker
        .probes
        .values()
        .filter(|t| t.elapsed() < Duration::from_secs(1))
        .count();
    let n = budget.saturating_sub(outstanding).min(candidates.len());
    let batch: Vec<_> = candidates.into_iter().take(n).collect();
    for (_, tab, _) in &batch {
        tracker.probes.insert(tab.id, Instant::now());
    }
    drop(tracker);
    for (when, tab, _) in batch {
        if state::journey::replayable(app, tab.id, &tab.url) {
            probe(app, tab, when, critical)?;
        }
    }
    Ok(())
}

fn probe(app: &AppHandle, tab: TabState, when: Instant, critical: bool) -> Result<(), String> {
    use webview2_com::{ExecuteScriptCompletedHandler, Microsoft::Web::WebView2::Win32::*};
    use windows::core::{BOOL, Interface, w};
    let id = tab.id;
    let Some(page) = app.get_webview(&tab_label(id)) else {
        return Ok(());
    };
    let app = app.clone();
    page.with_webview(move |view| unsafe {
        let Ok(core) = view.controller().CoreWebView2() else {
            return;
        };
        let Ok(audio) = core.cast::<ICoreWebView2_8>() else {
            return;
        };
        let Ok(suspension) = core.cast::<ICoreWebView2_3>() else {
            return;
        };
        let mut asleep = BOOL::default();
        if suspension.IsSuspended(&mut asleep).is_err() {
            return;
        }
        if asleep.as_bool() {
            if suspension.Resume().is_err() {
                return;
            }
            if let Ok(mut t) = app.state::<Activity>().0.lock() {
                t.asleep.remove(&id);
                t.samples.remove(&id);
            }
            state::emit_snapshot(&app);
        }
        let _ = core.ExecuteScript(
            w!("window.__microSleepState?.()"),
            &ExecuteScriptCompletedHandler::create(Box::new(move |status, value| {
                if status.is_ok() && value == "1" && !downloads::busy(&app) {
                    // Recheck before pausing without unloading the document.
                    if super::still_idle(&app, id, when) {
                        let _ = super::inspect(&app, tab, when, false);
                    }
                    return Ok(());
                }
                if status.is_err() || value != "2" || downloads::busy(&app) {
                    return Ok(());
                }
                let mut flag = BOOL::default();
                audio.IsDocumentPlayingAudio(&mut flag)?;
                if flag.as_bool() {
                    return Ok(());
                }
                audio.CanGoBack(&mut flag)?;
                if flag.as_bool() {
                    return Ok(());
                }
                audio.CanGoForward(&mut flag)?;
                if flag.as_bool() {
                    return Ok(());
                }
                let Ok(current) = snapshot(&app) else {
                    return Ok(());
                };
                if current.active_id == id
                    || current
                        .split
                        .is_some_and(|p| p.first_id == id || p.second_id == id)
                    || !current
                        .tabs
                        .iter()
                        .any(|t| t.id == id && !t.pinned && t.url == tab.url)
                    || !state::journey::replayable(&app, id, &tab.url)
                {
                    return Ok(());
                }
                let activity = app.state::<Activity>();
                let Ok(mut tracker) = activity.0.lock() else {
                    return Ok(());
                };
                if !tracker.policy.as_ref().is_some_and(|p| {
                    (critical || p.enabled)
                        && tauri::Url::parse(&tab.url)
                            .is_ok_and(|u| !excluded(u.host_str().unwrap_or(""), &p.exceptions))
                }) || tracker.visible.contains(&id)
                    || !tracker.probes.contains_key(&id)
                    || tracker.last.get(&id) != Some(&when)
                    || tracker.deferred.contains(&id)
                {
                    return Ok(());
                }
                tracker.asleep.insert(id);
                tracker.deferred.insert(id);
                tracker.frames.remove(&id);
                tracker.samples.remove(&id);
                tracker.probes.remove(&id);
                drop(tracker);
                if webviews::close_webview(&app, id).is_err() {
                    if let Ok(mut tracker) = activity.0.lock() {
                        tracker.asleep.remove(&id);
                        tracker.deferred.remove(&id);
                    }
                }
                state::emit_snapshot(&app);
                Ok(())
            })),
        );
    })
    .map_err(|e| e.to_string())
}

pub fn trim_overflow(app: &AppHandle) -> Result<(), String> {
    let count = live(app);
    if count <= 4 {
        return Ok(());
    }
    let (level, limit) = {
        let activity = app.state::<Activity>();
        let t = activity.0.lock().map_err(|e| e.to_string())?;
        let Some(p) = &t.policy else { return Ok(()) };
        (t.pressure, Limits::new(&p.preference, t.pressure).live)
    };
    if count > limit {
        trim(app, level)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn memory_modes_bound_live_views_and_protect_recent_tabs() {
        for (mode, live, warm, mib, seconds) in [
            ("memory", 12, 2, 160, 60),
            ("balanced", 24, 2, 256, 180),
            ("speed", 28, 10, 512, 600),
        ] {
            let limits = Limits::new(mode, Pressure::Normal);
            assert_eq!((limits.live, limits.warm), (live, warm));
            let heavy = mib << 20;
            assert!(!limits.due(Pressure::Normal, 0, 1800, seconds, heavy));
            assert!(!limits.due(Pressure::Normal, 1, 1800, seconds - 1, heavy));
            assert!(!limits.due(Pressure::Normal, 1, 1800, seconds, heavy - 1));
            assert!(limits.due(Pressure::Normal, 1, 1800, seconds, heavy));
            assert!(!limits.due(Pressure::Normal, warm, 1800, 1799, 0));
            assert!(limits.due(Pressure::Normal, warm, 1800, 1800, 0));
        }
    }
    #[test]
    fn pressure_escalates_in_stages() {
        let warning = Limits::new("speed", Pressure::Warning);
        assert_eq!((warning.live, warning.warm), (12, 2));
        assert!(!warning.due(Pressure::Warning, 2, 1800, 119, 0));
        assert!(warning.due(Pressure::Warning, 2, 1800, 120, 0));
        assert!(!warning.due(Pressure::Warning, 0, 1800, 120, 0));
        let critical = Limits::new("speed", Pressure::Critical);
        assert_eq!((critical.live, critical.warm), (4, 0));
        assert!(critical.due(Pressure::Critical, 0, 1800, 0, 0));
    }
    #[test]
    fn normal_cleanup_prefers_age_and_urgent_cleanup_prefers_size() {
        let recent = Instant::now();
        let old = recent - Duration::from_secs(1);
        assert!(priority(false, old, 1) < priority(false, recent, 2));
        assert!(priority(true, recent, 2) < priority(true, old, 1));
        assert!(priority(true, old, 2) < priority(true, recent, 2));
    }
}
