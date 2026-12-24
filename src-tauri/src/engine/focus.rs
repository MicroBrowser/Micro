use super::ShellEmitter;
use std::{sync::Mutex, time::Duration};

use tauri::{AppHandle, Emitter, Manager, Url};
use tokio::time::Instant;

pub const BLOCKED: &str = "This site is blocked during Focus.";

#[derive(Clone, Copy, PartialEq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
enum Phase {
    Focus,
    Break,
    LongBreak,
}

struct Session {
    minutes: u16,
    short_break: u16,
    long_break: u16,
    awake: u64,
    detect_idle: bool,
    was_idle: bool,
    repeat: bool,
    sites: Vec<String>,
    phase: Phase,
    round: u32,
    deadline: Instant,
    accounted: Instant,
    recordable: bool,
}

impl Session {
    fn phase_minutes(&self) -> u16 {
        match self.phase {
            Phase::Focus => self.minutes,
            Phase::Break => self.short_break,
            Phase::LongBreak => self.long_break,
        }
    }

    fn advance(&mut self, now: Instant) -> bool {
        if !self.repeat {
            return false;
        }
        match self.phase {
            Phase::Focus if self.round % 4 == 0 => {
                self.phase = Phase::LongBreak;
            }
            Phase::Focus => {
                self.phase = Phase::Break;
            }
            _ => {
                self.phase = Phase::Focus;
                self.round += 1;
            }
        }
        self.deadline = now + Duration::from_secs(u64::from(self.phase_minutes()) * 60);
        self.accounted = now;
        self.awake = super::browsing_time::awake_ms();
        self.was_idle = self.detect_idle && idle_ms() >= IDLE_LIMIT;
        true
    }
}

const IDLE_LIMIT: u64 = 5 * 60_000;

#[cfg(windows)]
fn idle_ms() -> u64 {
    use windows::Win32::{
        System::SystemInformation::GetTickCount,
        UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO},
    };
    let mut input = LASTINPUTINFO {
        cbSize: std::mem::size_of::<LASTINPUTINFO>() as u32,
        dwTime: 0,
    };
    // Only read the time of the last input, never the input itself.
    unsafe {
        if GetLastInputInfo(&mut input).as_bool() {
            return u64::from(GetTickCount().wrapping_sub(input.dwTime));
        }
    }
    0
}

#[cfg(not(windows))]
fn idle_ms() -> u64 {
    0
}

// Return credited time and the trailing idle portion for local history buckets.
fn credit(elapsed: u64, awake: u64, idle: u64, was_idle: bool) -> (u64, u64) {
    let tail = idle.saturating_sub(IDLE_LIMIT).min(elapsed);
    let mut active = elapsed.saturating_sub(tail).min(awake);
    if was_idle {
        active = if idle >= IDLE_LIMIT {
            0
        } else {
            active.min(idle)
        };
    }
    (active, tail)
}

fn record(app: &AppHandle, session: &mut Session, now: Instant) {
    if session.phase != Phase::Focus || !session.recordable {
        return;
    }
    let end = now.min(session.deadline);
    let elapsed = end.saturating_duration_since(session.accounted).as_millis() as u64;
    let late = now.saturating_duration_since(end).as_millis() as u64;
    let awake = super::browsing_time::awake_ms();
    let idle = if session.detect_idle {
        idle_ms().saturating_sub(late)
    } else {
        0
    };
    let (active, tail) = credit(
        elapsed,
        awake.saturating_sub(session.awake),
        idle,
        session.was_idle,
    );
    if active > 0 {
        super::browsing_time::record_focus(app, active, late + tail);
    }
    session.awake = awake;
    session.was_idle = idle >= IDLE_LIMIT;
    session.accounted = end;
}

pub fn checkpoint(app: &AppHandle) {
    if let Some(focus) = app.try_state::<Focus>() {
        if let Ok(mut value) = focus.0.lock() {
            if let Some(session) = value.as_mut() {
                record(app, session, Instant::now());
            }
        }
    }
}

pub(super) fn suspend_for_profile_switch(app: &AppHandle) {
    checkpoint(app);
    if let Ok(mut active) = app.state::<Focus>().0.lock() {
        *active = None;
    }
}

#[derive(Default)]
pub struct Focus(Mutex<Option<Session>>);

#[derive(serde::Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Action {
    Start {
        minutes: u16,
        #[serde(default, rename = "detectIdle")]
        detect_idle: bool,
        #[serde(rename = "shortBreak")]
        short_break: Option<u16>,
        #[serde(rename = "longBreak")]
        long_break: Option<u16>,
        repeat: bool,
        sites: Vec<String>,
    },
    Stop,
    SkipBreak,
}

#[derive(serde::Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    phase: Phase,
    round: u32,
    remaining_ms: u64,
    duration_ms: u64,
    blocked_sites: Vec<String>,
}

fn includes(host: &str, site: &str) -> bool {
    let host = host.trim_end_matches('.');
    host == site
        || host
            .strip_suffix(site)
            .is_some_and(|prefix| prefix.ends_with('.'))
}

fn sites_from(entries: Vec<String>) -> Result<Vec<String>, String> {
    if entries.len() > 100 {
        return Err("Enter at most 100 sites.".into());
    }
    let mut sites = Vec::new();
    for entry in entries {
        let entry = entry.trim();
        let address = if entry.contains("://") {
            entry.to_owned()
        } else {
            format!("https://{entry}")
        };
        let url = Url::parse(&address).map_err(|_| format!("Invalid site: {entry}"))?;
        let host = url
            .host_str()
            .ok_or_else(|| format!("Invalid site: {entry}"))?;
        if !matches!(url.scheme(), "https" | "http")
            || !url.username().is_empty()
            || url.password().is_some()
            || entry.len() > 1024
        {
            return Err(format!("Invalid site: {entry}"));
        }
        let host = host.trim_end_matches('.').to_owned();
        if host.is_empty() {
            return Err(format!("Invalid site: {entry}"));
        }
        if !sites.contains(&host) {
            sites.push(host);
        }
    }
    Ok(sites)
}

pub fn blocked(app: &AppHandle, url: &Url) -> bool {
    if !matches!(url.scheme(), "https" | "http") {
        return false;
    }
    let Some(host) = url.host_str() else {
        return false;
    };
    app.try_state::<Focus>().is_some_and(|focus| {
        focus.0.lock().is_ok_and(|session| {
            session.as_ref().is_some_and(|session| {
                session.phase == Phase::Focus
                    && session.deadline > Instant::now()
                    && session.sites.iter().any(|site| includes(host, site))
            })
        })
    })
}

fn snapshot(session: &Session) -> Snapshot {
    Snapshot {
        phase: session.phase,
        round: session.round,
        duration_ms: u64::from(session.phase_minutes()) * 60_000,
        remaining_ms: session
            .deadline
            .saturating_duration_since(Instant::now())
            .as_millis() as u64,
        blocked_sites: if session.phase == Phase::Focus {
            session.sites.clone()
        } else {
            Vec::new()
        },
    }
}

pub fn status(app: &AppHandle) -> Result<Option<Snapshot>, String> {
    Ok(app
        .state::<Focus>()
        .0
        .lock()
        .map_err(|e| e.to_string())?
        .as_ref()
        .map(snapshot))
}

fn publish(app: &AppHandle) -> Result<(), String> {
    if let Some(id) = super::video::current(app) {
        if super::state::tabs(app)?
            .iter()
            .any(|tab| tab.id == id && Url::parse(&tab.url).is_ok_and(|url| blocked(app, &url)))
        {
            super::video::restore(app, id)?;
        }
    }
    if let Some(view) = app.get_webview("peek") {
        if view.url().is_ok_and(|url| blocked(app, &url)) {
            view.close().map_err(|e| e.to_string())?;
            let _ = app.emit_shell("peek-dismiss", ());
        }
    }
    super::webviews::sync_visible(app)?;
    super::state::emit_snapshot(app);
    app.emit("focus-changed", status(app)?)
        .map_err(|e| e.to_string())
}

fn elapsed_message(next: Option<Phase>) -> &'static str {
    match next {
        None => "Focus session complete.",
        Some(Phase::Break) => "Focus round complete. Time for a break.",
        Some(Phase::LongBreak) => "Focus round complete. Time for a long break.",
        Some(Phase::Focus) => "Break over. Your next focus round has started.",
    }
}

fn schedule(app: AppHandle, mut deadline: Instant) {
    tauri::async_runtime::spawn(async move {
        loop {
            tokio::time::sleep_until(deadline).await;
            let (next, phase) = {
                let focus = app.state::<Focus>();
                let Ok(mut value) = focus.0.lock() else {
                    return;
                };
                let Some(session) = value
                    .as_mut()
                    .filter(|session| session.deadline == deadline)
                else {
                    return;
                };
                let now = Instant::now();
                if session.deadline <= now {
                    record(&app, session, now);
                    // Resume with one full phase instead of replaying missed rounds after sleep.
                    session.advance(now);
                }
                if session.deadline > now {
                    (Some(session.deadline), Some(session.phase))
                } else {
                    *value = None;
                    (None, None)
                }
            };
            // One alert for the current phase even after waking from sleep.
            let _ = app.emit_shell("focus-elapsed", elapsed_message(phase));
            if let Some(window) = app.get_window("main") {
                if matches!(window.is_focused(), Ok(false)) {
                    let _ = window
                        .request_user_attention(Some(tauri::UserAttentionType::Informational));
                }
            }
            if let Err(error) = publish(&app) {
                eprintln!("Could not update Focus: {error}");
            }
            let Some(next) = next else { return };
            deadline = next;
        }
    });
}

pub async fn change(app: AppHandle, action: Action) -> Result<(), String> {
    let deadline = {
        let focus = app.state::<Focus>();
        let mut value = focus.0.lock().map_err(|e| e.to_string())?;
        match action {
            Action::Start {
                minutes,
                detect_idle,
                short_break,
                long_break,
                repeat,
                sites,
            } => {
                if value.is_some() || !(5..=90).contains(&minutes) {
                    return Err(
                        "Choose a length and end any current session before starting.".into(),
                    );
                }
                let short_break = short_break.unwrap_or(5);
                let long_break = long_break.unwrap_or(15);
                if !(1..=30).contains(&short_break) || !(short_break..=60).contains(&long_break) {
                    return Err("Choose valid short and long breaks.".into());
                }
                let now = Instant::now();
                *value = Some(Session {
                    minutes,
                    short_break,
                    long_break,
                    awake: super::browsing_time::awake_ms(),
                    detect_idle,
                    was_idle: false,
                    repeat,
                    sites: sites_from(sites)?,
                    phase: Phase::Focus,
                    round: 1,
                    deadline: now + Duration::from_secs(u64::from(minutes) * 60),
                    accounted: now,
                    recordable: super::state::active_id(&app)
                        .is_some_and(|id| !super::state::private(&app, id)),
                });
            }
            Action::Stop => {
                if let Some(mut session) = value.take() {
                    record(&app, &mut session, Instant::now());
                }
            }
            Action::SkipBreak => {
                let session = value
                    .as_mut()
                    .filter(|session| session.phase != Phase::Focus)
                    .ok_or("There is no break to skip.")?;
                session.advance(Instant::now());
            }
        }
        value.as_ref().map(|session| session.deadline)
    };
    if let Some(deadline) = deadline {
        schedule(app.clone(), deadline);
    }
    publish(&app)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn domains_include_subdomains_at_label_boundaries() {
        let sites = sites_from(vec![
            "Example.COM.".into(),
            "https://example.com/path".into(),
        ])
        .unwrap();
        assert_eq!(sites, ["example.com"]);
        assert!(includes("news.example.com.", &sites[0]));
        assert!(!includes("notexample.com", &sites[0]));
        assert!(!includes("example.com.other.org", &sites[0]));
    }

    #[test]
    fn completion_alerts_describe_the_phase_that_just_started() {
        assert!(elapsed_message(None).contains("session complete"));
        assert!(elapsed_message(Some(Phase::Break)).contains("a break"));
        assert!(elapsed_message(Some(Phase::LongBreak)).contains("long break"));
        assert!(elapsed_message(Some(Phase::Focus)).contains("Break over"));
    }

    #[test]
    fn idle_detection_is_opt_in() {
        let action: Action =
            serde_json::from_str(r#"{"kind":"start","minutes":25,"repeat":false,"sites":[]}"#)
                .unwrap();
        assert!(matches!(
            action,
            Action::Start {
                detect_idle: false,
                ..
            }
        ));
    }

    #[test]
    fn idle_and_sleep_do_not_fill_the_daily_goal() {
        assert_eq!(
            credit(60_000, 60_000, IDLE_LIMIT + 20_000, false),
            (40_000, 20_000)
        );
        assert_eq!(
            credit(60_000, 60_000, IDLE_LIMIT + 80_000, true),
            (0, 60_000)
        );
        assert_eq!(credit(60_000, 60_000, 12_000, true), (12_000, 0));
        assert_eq!(credit(60_000, 2_000, 0, false), (2_000, 0));
    }

    #[test]
    fn fourth_round_has_a_long_break() {
        let now = Instant::now();
        let mut session = Session {
            minutes: 25,
            short_break: 7,
            long_break: 20,
            awake: 0,
            detect_idle: false,
            was_idle: false,
            repeat: true,
            sites: vec![],
            phase: Phase::Focus,
            round: 4,
            deadline: now,
            accounted: now,
            recordable: true,
        };
        assert!(session.advance(now));
        assert!(session.phase == Phase::LongBreak);
        assert_eq!(session.deadline - now, Duration::from_secs(1200));
        assert!(session.advance(now));
        assert!(session.phase == Phase::Focus);
        assert_eq!(session.round, 5);
        assert!(session.advance(now));
        assert_eq!(session.deadline - now, Duration::from_secs(420));
    }
}
