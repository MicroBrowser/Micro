use super::{BrowserState, layout::tab_label, state::TabState};
use std::{
    collections::{HashMap, HashSet},
    sync::Mutex,
    time::Instant,
};
use tauri::{AppHandle, Manager};

#[cfg(windows)]
pub(crate) mod memory;
#[cfg(windows)]
pub(crate) mod residency;
// Keep all page inspection inside the document.
pub const TRACK_INPUT: &str = r#"
(() => {
  // An opaque frame already protects the entire page. Leave its APIs untouched.
  if (window !== window.top) {
    try { if (!window.top.document) return; } catch { return; }
  }
  let edited = false;
  let editorDraft = false;
  for (const type of ["input","change","compositionstart"]) {
    addEventListener(type, e => {
      if (!e.isTrusted) return;
      edited = true;
      // Editors, custom controls and composition may keep drafts outside form fields.
      if (type === "compositionstart" || !["INPUT","TEXTAREA","SELECT"].includes(e.target?.tagName)) editorDraft = true;
    }, true);
  }
  // A page which started capture or WebRTC stays protected until navigation.
  let capture = false;
  for (const name of ["getUserMedia", "getDisplayMedia"]) {
    const devices = navigator.mediaDevices;
    if (devices?.[name]) devices[name] = new Proxy(devices[name], {
      apply(target, receiver, args) {
        capture = true;
        return Reflect.apply(target, receiver, args);
      }
    });
  }
  if (window.RTCPeerConnection) window.RTCPeerConnection = new Proxy(window.RTCPeerConnection, {
    construct(target, args, type) {
      capture = true;
      return Reflect.construct(target, args, type);
    }
  });
  // Return only an eligibility level. Form contents never leave the document.
  // 0 keeps running, 1 can pause in place, 2 can also reload or close.
  Object.defineProperty(window, "__microSleepState", {value: (depth = 0) => {
    if (capture || editorDraft || depth > 8 || document.pictureInPictureElement ||
        document.readyState !== "complete" || document.designMode === "on" ||
        document.querySelector("object,embed")) return 0;
    let pauseOnly = edited || window.scrollY !== 0 || window.scrollX !== 0;
    for (const media of document.querySelectorAll("audio,video")) {
      if (!media.paused && !media.ended) return 0;
    }
    for (const el of document.querySelectorAll("input,textarea,select,[contenteditable]")) {
      if (el.isContentEditable) {
        if (document.activeElement === el || el.hasChildNodes()) return 0;
        pauseOnly = true;
      } else if (el.tagName === "SELECT") {
        // Single selects without a default attribute implicitly select the first option.
        let explicit = false;
        for (const option of el.options) {
          if (option.defaultSelected) explicit = true;
          if (option.defaultSelected && !option.selected) return 0;
          if (option.selected && !option.defaultSelected && (el.multiple || option.index !== 0)) return 0;
        }
        if (!explicit && el.selectedIndex < 0 && el.options.length && !el.multiple) return 0;
      } else if (el.type === "checkbox" || el.type === "radio") {
        if (el.checked !== el.defaultChecked || el.indeterminate) return 0;
      } else if (el.type === "file") {
        if (el.files?.length) return 0;
      } else if (el.type !== "hidden" && el.value !== el.defaultValue) {
        return 0;
      }
    }
    for (const frame of document.querySelectorAll("iframe,frame")) {
      // Only a readable child with its own guard can vouch for a pause.
      try {
        if (!frame.contentDocument || !(frame.contentWindow.__microSleepState?.(depth + 1) >= 1)) return 0;
      } catch { return 0; }
      pauseOnly = true;
    }
    return pauseOnly ? 1 : 2;
  }});
})();
"#;

#[derive(Clone, serde::Deserialize)]
pub struct Policy {
    enabled: bool,
    minutes: u64,
    preference: String,
    exceptions: Vec<String>,
}

impl Policy {
    fn keep(&self) -> usize {
        match self.preference.as_str() {
            "speed" => 3,
            "memory" => 0,
            _ => 2,
        }
    }
}
#[derive(Default)]
struct Tracker {
    #[cfg(windows)]
    policy: Option<Policy>,
    #[cfg(windows)]
    pressure: memory::Pressure,
    #[cfg(windows)]
    signal_trim: Option<Instant>,
    #[cfg(windows)]
    probes: HashMap<u32, Instant>,
    #[cfg(windows)]
    creating: usize,
    #[cfg(windows)]
    frames: HashMap<u32, (u32, u32)>,
    #[cfg(windows)]
    samples: HashMap<u32, (Instant, u64)>,
    #[cfg(windows)]
    sampled: Option<Instant>,
    last: HashMap<u32, Instant>,
    visible: Vec<u32>,
    // Discarded and restored tabs need a fresh navigation. Suspended tabs
    // keep their native session history and are resumed by WebView2 on show.
    deferred: HashSet<u32>,
    asleep: HashSet<u32>,
    pause_only: HashSet<u32>,
}
impl Tracker {
    #[cfg(windows)]
    fn renderer_bytes(&self, id: u32) -> u64 {
        self.samples
            .get(&id)
            .filter(|(stamp, _)| self.asleep.contains(&id) || stamp.elapsed().as_secs() < 65)
            .map_or(0, |(_, size)| *size)
    }

    #[cfg(not(windows))]
    fn renderer_bytes(&self, _id: u32) -> u64 {
        0
    }
}

#[derive(Default)]
pub struct Activity(Mutex<Tracker>);

// Only for closed tabs. Discarded pages still need their wake records.
pub(super) fn forget_closed(app: &AppHandle, id: u32) -> Result<(), String> {
    let activity = app.state::<Activity>();
    let mut tracker = activity.0.lock().map_err(|e| e.to_string())?;
    tracker.visible.retain(|&tab| tab != id);
    tracker.last.remove(&id);
    tracker.asleep.remove(&id);
    tracker.deferred.remove(&id);
    tracker.pause_only.remove(&id);
    #[cfg(windows)]
    {
        tracker.probes.remove(&id);
        tracker.frames.remove(&id);
        tracker.samples.remove(&id);
    }
    Ok(())
}

pub(super) fn reset_for_profile_switch(app: &AppHandle) {
    if let Ok(mut tracker) = app.state::<Activity>().0.lock() {
        *tracker = Tracker::default();
    }
}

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
    mark_restored(app, [id]);
}

pub(super) fn mark_restored(app: &AppHandle, ids: impl IntoIterator<Item = u32>) {
    if let Ok(mut tracker) = app.state::<Activity>().0.lock() {
        for id in ids {
            tracker.deferred.insert(id);
            tracker.asleep.insert(id);
        }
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
    let open: HashSet<_> = state
        .tabs
        .iter()
        .map(|t| t.id)
        .chain(state.parked.iter().copied())
        .collect();
    #[cfg(windows)]
    tracker
        .probes
        .retain(|id, _| open.contains(id) && !visible.contains(id));
    #[cfg(windows)]
    {
        tracker.frames.retain(|id, _| open.contains(id));
        tracker
            .samples
            .retain(|id, _| open.contains(id) && !visible.contains(id));
    }
    tracker.last.retain(|id, _| open.contains(id));
    tracker.deferred.retain(|id| open.contains(id));
    tracker.asleep.retain(|id| open.contains(id));
    tracker
        .pause_only
        .retain(|id| open.contains(id) && !visible.contains(id));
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

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Cleanup {
    hours: u64,
    suggest: bool,
    #[serde(default)]
    approved: Vec<u32>,
}

fn idle_candidates(
    tracker: &Tracker,
    state: &BrowserState,
    policy: &Policy,
    hours: u64,
) -> Vec<(Instant, TabState)> {
    let Some(active) = state
        .tabs
        .iter()
        .find(|t| t.id == state.active_id && !t.private)
    else {
        return vec![];
    };
    let mut found = Vec::new();
    for tab in &state.tabs {
        if tab.id == state.active_id
            || tab.space != active.space
            || tab.pinned
            || tab.private
            || tab.group.is_some()
            || tracker.pause_only.contains(&tab.id)
            || tab.audible
            || tracker.visible.contains(&tab.id)
            || state
                .split
                .as_ref()
                .is_some_and(|s| s.first_id == tab.id || s.second_id == tab.id)
        {
            continue;
        }
        let Some(&last) = tracker.last.get(&tab.id) else {
            continue;
        };
        if last.elapsed().as_secs() < hours.saturating_mul(3600) {
            continue;
        }
        let Ok(url) = tauri::Url::parse(&tab.url) else {
            continue;
        };
        if matches!(url.scheme(), "http" | "https")
            && !excluded(url.host_str().unwrap_or(""), &policy.exceptions)
        {
            found.push((last, tab.clone()));
        }
    }
    found.sort_by_key(|(last, _)| *last);
    found
}

fn close_idle(app: &AppHandle, tab: &TabState, when: Instant) -> Result<(), String> {
    if super::downloads::busy(app) || super::video::current(app) == Some(tab.id) {
        return Ok(());
    }
    let stale = app
        .state::<Activity>()
        .0
        .lock()
        .is_ok_and(|t| t.last.get(&tab.id) == Some(&when) && !t.visible.contains(&tab.id));
    if stale && super::state::close_idle(app, tab)? {
        super::webviews::close_webview(app, tab.id)?;
        forget_closed(app, tab.id)?;
        super::state::emit_snapshot(app);
    }
    Ok(())
}

pub fn cleanup(app: &AppHandle, policy: &Policy, options: Cleanup) -> Result<Vec<u32>, String> {
    if super::downloads::busy(app) {
        return Ok(vec![]);
    }
    let state = super::snapshot(app)?;
    let activity = app.state::<Activity>();
    let tracker = activity.0.lock().map_err(|e| e.to_string())?;
    let auto = (1..=8760).contains(&options.hours);
    let review = options.suggest || !options.approved.is_empty();
    let threshold = if auto { options.hours } else { 24 };
    let candidates = idle_candidates(
        &tracker,
        &state,
        policy,
        if review { threshold.min(24) } else { threshold },
    );
    let mut suggestions = Vec::new();
    let mut close = Vec::new();
    for (when, tab) in candidates {
        if super::video::current(app) == Some(tab.id) {
            continue;
        }
        let approved = options.approved.contains(&tab.id);
        if approved || (auto && when.elapsed().as_secs() >= threshold * 3600) {
            if approved || close.len() < 4 {
                close.push((when, tracker.asleep.contains(&tab.id), tab));
            }
        } else if review {
            suggestions.push(tab.id);
        }
    }
    drop(tracker);
    for (when, sleeping, tab) in close {
        // Pause-only pages were excluded before selecting cleanup candidates.
        if sleeping {
            close_idle(app, &tab, when)?
        } else {
            inspect(app, tab, when, true)?
        }
    }
    Ok(suggestions)
}

pub fn check(app: &AppHandle, policy: Policy) -> Result<(), String> {
    #[cfg(windows)]
    let level = memory::pressure(app);
    #[cfg(windows)]
    let pressure = level == memory::Pressure::Critical;
    #[cfg(not(windows))]
    let pressure = critical();
    #[cfg(windows)]
    {
        let already_trimmed = {
            let activity = app.state::<Activity>();
            let mut tracker = activity.0.lock().map_err(|e| e.to_string())?;
            tracker.policy = Some(policy.clone());
            tracker.trimmed_since_tick(level)
        };
        if policy.enabled && !super::downloads::busy(app) {
            memory::sample(app);
        }
        // Let the event replace one scheduled batch instead of evicting twice.
        if !already_trimmed {
            residency::trim(app, level)?;
        }
    }
    if (!policy.enabled && !pressure) || super::downloads::busy(app) {
        return Ok(());
    }
    let state = super::snapshot(app)?;
    let activity = app.state::<Activity>();
    let tracker = activity.0.lock().map_err(|e| e.to_string())?;
    let candidates = eligible(&tracker, state.tabs, &policy, pressure);
    drop(tracker);
    for (when, tab) in candidates {
        inspect(app, tab, when, false)?;
    }
    Ok(())
}

fn eligible(
    tracker: &Tracker,
    tabs: Vec<TabState>,
    policy: &Policy,
    pressure: bool,
) -> Vec<(Instant, TabState)> {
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
        #[cfg(windows)]
        if tracker
            .probes
            .get(&tab.id)
            .is_some_and(|t| t.elapsed().as_secs() < 5)
        {
            continue;
        }
        if let Some(&when) = tracker.last.get(&tab.id) {
            candidates.push((when, tab));
        }
    }
    candidates.sort_by_key(|(when, _)| std::cmp::Reverse(*when));
    let keep = if pressure { 0 } else { policy.keep() };
    let timeout = if pressure {
        30
    } else {
        (policy.minutes.clamp(1, 1440) * 60).min(300)
    };
    // Pause in place before the unload deadline. Keep the recent set hot,
    // even when an individual renderer is large.
    let busy = candidates.len() >= 12;
    let mut ready = Vec::new();
    for (when, tab) in candidates.into_iter().skip(keep).rev() {
        let elapsed = when.elapsed().as_secs();
        let early = elapsed >= 60
            && match policy.preference.as_str() {
                "memory" => true,
                "balanced" => busy || tracker.renderer_bytes(tab.id) >= 128 * 1024 * 1024,
                _ => false,
            };
        if elapsed >= timeout || early {
            ready.push((when, tab));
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
fn inspect(app: &AppHandle, tab: TabState, when: Instant, cleanup: bool) -> Result<(), String> {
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
        let script = w!("window.__microSleepState?.()");
        let _ = core.ExecuteScript(
            script,
            &ExecuteScriptCompletedHandler::create(Box::new(move |result, value| {
                let pause_only = value == "1";
                if value != "2" && (!pause_only || cleanup) {
                    return Ok(());
                };
                let mut playing = BOOL::default();
                if result.is_err()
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
                if cleanup {
                    let _ = close_idle(&app, &tab, when);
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
                            if pause_only {
                                tracker.pause_only.insert(id);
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
            sequence: 1,
            icon_scope: 0,
            parked: vec![],
            private_count: 0,
            can_return: false,
            can_reopen: false,
            groups: vec![],
            spaces: vec![],
            tabs: (1..=5)
                .map(|id| TabState {
                    space: 0,
                    pinned: false,
                    muted: false,
                    audible: false,
                    private: false,
                    group: None,
                    id,
                    title: String::new(),
                    url: format!("https://{id}.example.org/"),
                })
                .collect(),
            navigation: Default::default(),
            failed: Vec::new(),
            failure_reasons: Default::default(),
            sleeping: Vec::new(),
            active_id: 1,
            split: None,
        }
    }

    #[test]
    fn cleanup_protects_active_pinned_grouped_playing_and_excepted_tabs() {
        let mut tracker = Tracker::default();
        let mut state = sample();
        update_activity(&mut tracker, &state, &[1], Instant::now());
        let policy = Policy {
            enabled: false,
            minutes: 1,
            preference: "balanced".into(),
            exceptions: vec!["5.example.org".into()],
        };
        assert!(idle_candidates(&tracker, &state, &policy, 12).is_empty());
        assert_eq!(idle_candidates(&tracker, &state, &policy, 0).len(), 3);
        tracker.pause_only.insert(2);
        assert!(
            !idle_candidates(&tracker, &state, &policy, 0)
                .iter()
                .any(|(_, tab)| tab.id == 2)
        );
        update_activity(&mut tracker, &state, &[2], Instant::now());
        assert!(!tracker.pause_only.contains(&2));
        update_activity(&mut tracker, &state, &[1], Instant::now());
        state.tabs[1].pinned = true;
        state.tabs[2].group = Some(1);
        state.tabs[3].audible = true;
        assert!(idle_candidates(&tracker, &state, &policy, 0).is_empty());
        state.tabs[1].pinned = false;
        state.tabs[1].private = true;
        assert!(idle_candidates(&tracker, &state, &policy, 0).is_empty());
    }

    #[test]
    fn keep_recent_and_sleep_oldest_first() {
        let mut tracker = Tracker::default();
        let state = sample();
        let old = Instant::now() - std::time::Duration::from_secs(120);
        update_activity(&mut tracker, &state, &[1], old);
        for id in 2..=5 {
            tracker
                .last
                .insert(id, old + std::time::Duration::from_secs(id as u64));
        }
        for (preference, expected) in [
            ("balanced", vec![2, 3]),
            ("speed", vec![2]),
            ("memory", vec![2, 3, 4, 5]),
        ] {
            let policy = Policy {
                enabled: true,
                minutes: 1,
                exceptions: vec![],
                preference: preference.into(),
            };
            assert_eq!(
                eligible(&tracker, state.tabs.clone(), &policy, false)
                    .into_iter()
                    .map(|(_, tab)| tab.id)
                    .collect::<Vec<_>>(),
                expected
            );
        }
    }
    #[test]
    fn default_pause_precedes_the_release_threshold() {
        let mut tracker = Tracker::default();
        let state = sample();
        let policy = Policy {
            enabled: true,
            minutes: 30,
            preference: "balanced".into(),
            exceptions: vec![],
        };
        let now = Instant::now();
        update_activity(&mut tracker, &state, &[1], now);
        tracker
            .last
            .insert(2, now - std::time::Duration::from_secs(301));
        tracker
            .last
            .insert(3, now - std::time::Duration::from_secs(290));
        let ready = eligible(&tracker, state.tabs, &policy, false);
        assert_eq!(ready.len(), 1);
        assert_eq!(ready[0].1.id, 2);
    }

    #[test]
    fn early_pause_preserves_recent_tabs_and_respects_the_mode() {
        let mut state = sample();
        for id in 6..=14 {
            state.tabs.push(TabState {
                id,
                ..state.tabs[1].clone()
            });
        }
        let mut tracker = Tracker::default();
        let now = Instant::now();
        update_activity(&mut tracker, &state, &[1], now);
        for id in 2..=14 {
            tracker
                .last
                .insert(id, now - std::time::Duration::from_secs(80 - id as u64));
        }
        tracker
            .last
            .insert(2, now - std::time::Duration::from_secs(45));
        let ready = |mode: &str, enabled| {
            let policy = Policy {
                enabled,
                minutes: 30,
                preference: mode.into(),
                exceptions: vec![],
            };
            eligible(&tracker, state.tabs.clone(), &policy, false)
                .into_iter()
                .map(|(_, t)| t.id)
                .collect::<Vec<_>>()
        };
        assert_eq!(ready("balanced", true), (3..=13).collect::<Vec<_>>());
        assert_eq!(ready("memory", true), (3..=14).collect::<Vec<_>>());
        assert!(ready("speed", true).is_empty());
        assert!(ready("balanced", false).is_empty());
    }

    #[cfg(windows)]
    #[test]
    fn small_sessions_only_pause_heavy_pages_early_with_fresh_samples() {
        let mut tracker = Tracker::default();
        let mut state = sample();
        for id in 6..=8 {
            state.tabs.push(TabState {
                id,
                ..state.tabs[1].clone()
            });
        }
        let now = Instant::now();
        update_activity(&mut tracker, &state, &[1], now);
        let old = now - std::time::Duration::from_secs(90);
        tracker.last.insert(2, old);
        tracker.last.insert(3, old);
        tracker.last.insert(5, old);
        for id in [2, 3, 4] {
            tracker
                .samples
                .insert(id, (if id == 3 { old } else { now }, 128 * 1024 * 1024));
        }
        let policy = Policy {
            enabled: true,
            minutes: 30,
            preference: "balanced".into(),
            exceptions: vec![],
        };
        let ready = eligible(&tracker, state.tabs, &policy, false);
        assert_eq!(ready.len(), 1);
        assert_eq!(ready[0].1.id, 2);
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
            .map(|(_, t)| t.id)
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
