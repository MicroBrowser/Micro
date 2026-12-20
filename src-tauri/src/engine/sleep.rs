use super::{BrowserState, layout::tab_label, state::TabState};
use std::{
    collections::{HashMap, HashSet},
    sync::Mutex,
    time::Instant,
};
use tauri::{AppHandle, Manager};

// Keep the guard in the document so checking an idle page never reads form values.
pub const TRACK_INPUT: &str = r#"
(() => {
  let edited = false;
  for (const type of ["input","change","compositionstart"]) {
    addEventListener(type, e => { if(e.isTrusted) edited = true; }, true);
  }
  Object.defineProperty(window, "__microCanSleep", {value: () =>
    !edited && document.readyState === "complete" &&
    !document.querySelector("iframe,frame,object,embed,[contenteditable=true]") &&
    !Array.from(document.querySelectorAll("audio,video")).some(el => !el.paused && !el.ended) &&
    !Array.from(document.querySelectorAll("textarea,input")).some(el =>
      el.value !== el.defaultValue || el.checked !== el.defaultChecked)
  });
})();
"#;

#[derive(serde::Deserialize)]
pub struct Policy {
    enabled: bool,
    minutes: u64,
    preference: String,
    exceptions: Vec<String>,
}

#[derive(Default)]
struct Tracker {
    last: HashMap<u32, Instant>,
    visible: Vec<u32>,
    // Only tabs restored from disk need a fresh navigation. Suspended tabs
    // keep their native session history and are resumed by WebView2 on show.
    deferred: HashSet<u32>,
    asleep: HashSet<u32>,
}
#[derive(Default)]
pub struct Activity(Mutex<Tracker>);

pub fn sleeping(app: &AppHandle) -> Result<Vec<u32>, String> {
    Ok(app
        .state::<Activity>()
        .0
        .lock()
        .map_err(|e| e.to_string())?
        .asleep
        .iter()
        .copied()
        .collect())
}

pub fn mark(app: &AppHandle, id: u32) {
    if let Ok(mut tracker) = app.state::<Activity>().0.lock() {
        tracker.deferred.insert(id);
        tracker.asleep.insert(id);
    }
}

pub fn observe(
    app: &AppHandle,
    state: &BrowserState,
    visible: &[u32],
) -> Result<Vec<TabState>, String> {
    let activity = app.state::<Activity>();
    let mut tracker = activity.0.lock().map_err(|e| e.to_string())?;
    Ok(update_activity(
        &mut tracker,
        state,
        visible,
        Instant::now(),
    ))
}

fn update_activity(
    tracker: &mut Tracker,
    state: &BrowserState,
    visible: &[u32],
    now: Instant,
) -> Vec<TabState> {
    let open: HashSet<_> = state.tabs.iter().map(|t| t.id).collect();
    tracker.last.retain(|id, _| open.contains(id));
    tracker.deferred.retain(|id| open.contains(id));
    tracker.asleep.retain(|id| open.contains(id));
    let mut wake = Vec::new();
    for tab in &state.tabs {
        let id = tab.id;
        if visible.contains(&id) || tracker.visible.contains(&id) {
            tracker.last.insert(id, now);
        } else {
            tracker.last.entry(id).or_insert(now);
        }
        if visible.contains(&id) && tracker.asleep.remove(&id) && tracker.deferred.remove(&id) {
            wake.push(tab.clone());
        }
    }
    tracker.visible = visible.to_vec();
    wake
}

fn excluded(host: &str, exceptions: &[String]) -> bool {
    let host = host.trim_end_matches('.');
    exceptions.iter().any(|site| {
        host == site
            || host
                .strip_suffix(site)
                .is_some_and(|prefix| prefix.ends_with('.'))
    })
}

#[cfg(windows)]
fn critical() -> bool {
    use windows::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
    let mut status = MEMORYSTATUSEX {
        dwLength: std::mem::size_of::<MEMORYSTATUSEX>() as u32,
        ..Default::default()
    };
    unsafe { GlobalMemoryStatusEx(&mut status).is_ok() && status.dwMemoryLoad >= 95 }
}
#[cfg(not(windows))]
fn critical() -> bool {
    false
}

pub fn check(app: &AppHandle, policy: Policy) -> Result<(), String> {
    let pressure = critical();
    if (!policy.enabled && !pressure) || super::downloads::busy(app) {
        return Ok(());
    }
    let state = super::snapshot(app)?;
    let activity = app.state::<Activity>();
    let tracker = activity.0.lock().map_err(|e| e.to_string())?;
    let candidates = eligible(&tracker, state.tabs, &policy, pressure);
    drop(tracker);
    for (when, tab, heavy_only) in candidates {
        inspect(app, tab, when, heavy_only)?;
    }
    Ok(())
}

fn eligible(
    tracker: &Tracker,
    tabs: Vec<TabState>,
    policy: &Policy,
    pressure: bool,
) -> Vec<(Instant, TabState, bool)> {
    let mut candidates = Vec::new();
    if !pressure && !policy.enabled {
        return Vec::new();
    }
    for tab in tabs {
        if tracker.visible.contains(&tab.id)
            || tracker.asleep.contains(&tab.id)
            || (tab.pinned && !pressure)
        {
            continue;
        }
        let Ok(url) = tauri::Url::parse(&tab.url) else {
            continue;
        };
        if !matches!(url.scheme(), "http" | "https")
            || excluded(url.host_str().unwrap_or(""), &policy.exceptions)
        {
            continue;
        }
        if let Some(&when) = tracker.last.get(&tab.id) {
            candidates.push((when, tab));
        }
    }
    candidates.sort_by_key(|(when, _)| std::cmp::Reverse(*when));
    let keep = if pressure {
        0
    } else {
        match policy.preference.as_str() {
            "speed" => 3,
            "memory" => 0,
            _ => 1,
        }
    };
    let timeout = if pressure {
        30
    } else {
        policy.minutes.clamp(1, 1440) * 60
    };
    let mut ready = Vec::new();
    for (when, tab) in candidates.into_iter().skip(keep).rev() {
        let elapsed = when.elapsed().as_secs();
        if elapsed >= timeout || (policy.preference == "memory" && elapsed >= timeout / 2) {
            ready.push((when, tab, elapsed < timeout));
        }
    }
    ready
}

#[cfg(not(windows))]
fn inspect(_: &AppHandle, _: TabState, _: Instant, _: bool) -> Result<(), String> {
    Ok(())
}

#[cfg(windows)]
fn still_idle(app: &AppHandle, id: u32, when: Instant) -> bool {
    app.state::<Activity>().0.lock().is_ok_and(|tracker| {
        tracker.last.get(&id) == Some(&when)
            && !tracker.visible.contains(&id)
            && !tracker.asleep.contains(&id)
    })
}

#[cfg(windows)]
fn inspect(app: &AppHandle, tab: TabState, when: Instant, heavy_only: bool) -> Result<(), String> {
    use webview2_com::{
        ExecuteScriptCompletedHandler,
        Microsoft::Web::WebView2::Win32::{ICoreWebView2_3, ICoreWebView2_8},
        TrySuspendCompletedHandler,
    };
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
        let script =
            w!("window.__microCanSleep?.() ? (performance.memory?.usedJSHeapSize || 0) : null");
        let _ = core.ExecuteScript(
            script,
            &ExecuteScriptCompletedHandler::create(Box::new(move |result, value| {
                let Ok(bytes) = value.parse::<u64>() else {
                    return Ok(());
                };
                let mut playing = BOOL::default();
                if result.is_err()
                    || (heavy_only && bytes < 128 * 1024 * 1024)
                    || audio.IsDocumentPlayingAudio(&mut playing).is_err()
                    || playing.as_bool()
                    || super::downloads::busy(&app)
                {
                    return Ok(());
                }
                let Ok(state) = super::snapshot(&app) else {
                    return Ok(());
                };
                if state.active_id == id
                    || state
                        .split
                        .is_some_and(|s| s.first_id == id || s.second_id == id)
                    || !state.tabs.iter().any(|t| t.id == id && t.url == tab.url)
                {
                    return Ok(());
                }
                let Ok(page) = audio.cast::<ICoreWebView2_3>() else {
                    return Ok(());
                };
                if !still_idle(&app, id, when) {
                    return Ok(());
                }
                let owner = app.clone();
                let suspended = page.clone();
                // Best effort. Never destroy a live page if suspension is refused.
                let _ = page.TrySuspend(&TrySuspendCompletedHandler::create(Box::new(
                    move |result, ok| {
                        if !ok || result.is_err() {
                            return Ok(());
                        }
                        let marked = owner.state::<Activity>().0.lock().is_ok_and(|mut tracker| {
                            if tracker.visible.contains(&id) || tracker.last.get(&id) != Some(&when)
                            {
                                return false;
                            }
                            tracker.asleep.insert(id)
                        });
                        if marked {
                            super::state::emit_snapshot(&owner);
                        } else {
                            let _ = suspended.Resume();
                        }
                        Ok(())
                    },
                )));
                Ok(())
            })),
        );
    })
    .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn exception_matches_domain_boundaries() {
        let sites = vec!["example.org".to_owned()];
        assert!(excluded("example.org", &sites));
        assert!(excluded("a.example.org.", &sites));
        assert!(!excluded("notexample.org", &sites));
        assert!(!excluded("example.org.fake", &sites));
    }

    fn sample() -> BrowserState {
        BrowserState {
            groups: vec![],
            spaces: vec![],
            tabs: (1..=5)
                .map(|id| TabState {
                    space: 0,
                    pinned: false,
                    group: None,
                    id,
                    title: String::new(),
                    url: format!("https://{id}.example.org/"),
                })
                .collect(),
            navigation: Default::default(),
            failed: Vec::new(),
            sleeping: Vec::new(),
            active_id: 1,
            split: None,
        }
    }

    #[test]
    fn visible_and_exempt_pages_survive_critical_pressure() {
        let mut tracker = Tracker::default();
        let state = sample();
        let old = Instant::now() - std::time::Duration::from_secs(120);
        update_activity(&mut tracker, &state, &[1, 2], old);
        let policy = Policy {
            enabled: false,
            minutes: 1,
            preference: "balanced".into(),
            exceptions: vec!["3.example.org".into()],
        };
        assert!(eligible(&tracker, state.tabs.clone(), &policy, false).is_empty());
        let ids: HashSet<_> = eligible(&tracker, state.tabs, &policy, true)
            .into_iter()
            .map(|(_, t, _)| t.id)
            .collect();
        assert_eq!(ids, HashSet::from([4, 5]));
    }

    #[test]
    fn suspended_tabs_resume_in_place_even_in_a_split() {
        let mut tracker = Tracker::default();
        let state = sample();
        tracker.asleep.extend([1, 2, 3]);
        tracker.deferred.insert(3);
        let now = Instant::now();
        assert!(update_activity(&mut tracker, &state, &[1, 2], now).is_empty());
        assert_eq!(tracker.asleep, HashSet::from([3]));
        assert_eq!(update_activity(&mut tracker, &state, &[3], now)[0].id, 3);
    }

    #[test]
    fn wake_only_once_and_reset_the_timeout_when_leaving() {
        let mut tracker = Tracker::default();
        let state = sample();
        tracker.asleep.insert(2);
        tracker.deferred.insert(2);
        let now = Instant::now();
        let wake = update_activity(&mut tracker, &state, &[1, 2], now);
        assert_eq!(wake[0].id, 2);
        assert!(update_activity(&mut tracker, &state, &[1, 2], now).is_empty());
        let later = now + std::time::Duration::from_secs(60);
        update_activity(&mut tracker, &state, &[1], later);
        assert_eq!(tracker.last[&2], later);
    }
}
