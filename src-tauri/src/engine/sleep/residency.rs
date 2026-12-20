//! Keep a small working set without evicting pages that cannot be replayed.
use super::super::{
    downloads,
    layout::tab_label,
    snapshot,
    state::{self, TabState},
    webviews,
};
use super::{Activity, excluded};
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

pub fn trim(app: &AppHandle, critical: bool) -> Result<(), String> {
    let count = live(app);
    if (!critical && count <= SOFT) || downloads::busy(app) {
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
                || tracker
                    .probes
                    .get(&id)
                    .is_some_and(|t| t.elapsed() < Duration::from_secs(30))
                || excluded(url.host_str()?, &policy.exceptions)
            {
                return None;
            }
            Some((*tracker.last.get(&id)?, tab.clone()))
        })
        .collect();
    candidates.sort_by_key(|(last, t)| (*last, t.id));
    let budget = if critical { 4 } else { (count - SOFT).min(4) };
    let keep = if critical { 0 } else { policy.keep() };
    let outstanding = tracker
        .probes
        .values()
        .filter(|t| t.elapsed() < Duration::from_secs(1))
        .count();
    let n = budget
        .saturating_sub(outstanding)
        .min(candidates.len().saturating_sub(keep));
    let batch: Vec<_> = candidates.into_iter().take(n).collect();
    for (_, tab) in &batch {
        tracker.probes.insert(tab.id, Instant::now());
    }
    drop(tracker);
    for (when, tab) in batch {
        if state::journey::replayable(app, tab.id, &tab.url) {
            probe(app, tab, when)?;
        }
    }
    Ok(())
}

fn probe(app: &AppHandle, tab: TabState, when: Instant) -> Result<(), String> {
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
            w!("window.__microCanSleep?.() === true"),
            &ExecuteScriptCompletedHandler::create(Box::new(move |status, value| {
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
                    tauri::Url::parse(&tab.url)
                        .is_ok_and(|u| !excluded(u.host_str().unwrap_or(""), &p.exceptions))
                }) || tracker.visible.contains(&id)
                    || tracker.last.get(&id) != Some(&when)
                    || tracker.deferred.contains(&id)
                {
                    return Ok(());
                }
                tracker.asleep.insert(id);
                tracker.deferred.insert(id);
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
