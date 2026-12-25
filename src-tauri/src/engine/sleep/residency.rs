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
const SOFT: usize = 24;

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
    use webview2_com::{Microsoft::Web::WebView2::Win32::*, ProcessFailedEventHandler};
    let owner = app.clone();
    let mut last: Option<Instant> = None;
    unsafe {
        let mut token = 0;
        core.add_ProcessFailed(
            &ProcessFailedEventHandler::create(Box::new(move |sender, args| {
                let (Some(sender), Some(args)) = (sender, args) else {
                    return Ok(());
                };
                let mut kind = COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED;
                args.ProcessFailedKind(&mut kind)?;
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

fn due(level: Pressure, rank: usize, keep: usize, seconds: u64, idle: u64, bytes: u64) -> bool {
    match level {
        Pressure::Critical => true,
        Pressure::Warning => rank >= keep.min(1) && idle >= seconds.min(120),
        Pressure::Normal => {
            (rank >= keep && idle >= seconds)
                || (rank > 0 && bytes >= 256 * 1024 * 1024 && idle >= 180)
        }
    }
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
            let bytes = tracker
                .samples
                .get(&id)
                .filter(|(stamp, _)| stamp.elapsed().as_secs() < 65)
                .map_or(0, |(_, size)| *size);
            Some((*tracker.last.get(&id)?, tab.clone(), bytes))
        })
        .collect();
    candidates.sort_by_key(|(last, t, _)| std::cmp::Reverse((*last, t.id)));
    let overflow = count.saturating_sub(SOFT);
    let keep = policy.keep();
    let seconds = policy.minutes.clamp(1, 1440) * 60;
    let mut candidates: Vec<_> = candidates
        .into_iter()
        .enumerate()
        .filter_map(|(rank, (last, tab, bytes))| {
            if !due(level, rank, keep, seconds, last.elapsed().as_secs(), bytes)
                && !(overflow > 0 && rank >= keep)
            {
                return None;
            }

            Some((last, tab, bytes))
        })
        .collect();
    candidates.sort_by_key(|(last, _, bytes)| (std::cmp::Reverse(*bytes), *last));
    let budget: usize = if critical {
        4
    } else if overflow > 0 {
        overflow.min(4)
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
            }
            state::emit_snapshot(&app);
        }
        let _ = core.ExecuteScript(
            w!("window.__microCanSleep?.() === true ? (scrollY === 0 && scrollX === 0) : null"),
            &ExecuteScriptCompletedHandler::create(Box::new(move |status, value| {
                if status.is_ok() && value == "false" && !downloads::busy(&app) {
                    // A reload would lose the reading position. Pause in place instead.
                    if super::still_idle(&app, id, when) {
                        let _ = super::inspect(&app, tab, when, false);
                    }
                    return Ok(());
                }
                if status.is_err() || value != "true" || downloads::busy(&app) {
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
    if live(app) > SOFT {
        trim(app, Pressure::Normal)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn idle_discard_keeps_recent_and_respects_timeout() {
        assert!(!due(Pressure::Normal, 1, 2, 1800, 3600, 0));
        assert!(!due(Pressure::Normal, 2, 2, 1800, 1799, 0));
        assert!(due(Pressure::Normal, 2, 2, 1800, 1800, 0));
        assert!(due(Pressure::Normal, 0, 0, 60, 60, 0));
    }
    #[test]
    fn large_renderer_may_release_early_but_preserves_instant_switch() {
        let heavy = 256 * 1024 * 1024;
        assert!(!due(Pressure::Normal, 0, 2, 1800, 200, heavy));
        assert!(!due(Pressure::Normal, 1, 2, 1800, 179, heavy));
        assert!(!due(Pressure::Normal, 1, 2, 1800, 180, heavy - 1));
        assert!(due(Pressure::Normal, 1, 2, 1800, 180, heavy));
    }
    #[test]
    fn pressure_escalates_in_stages() {
        assert!(!due(Pressure::Warning, 1, 2, 1800, 119, 0));
        assert!(due(Pressure::Warning, 1, 2, 1800, 120, 0));
        assert!(!due(Pressure::Warning, 0, 2, 1800, 120, 0));
        assert!(due(Pressure::Critical, 0, 2, 1800, 0, 0));
    }
}
