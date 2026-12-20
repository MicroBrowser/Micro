use std::{collections::BTreeMap, fs, path::PathBuf, sync::Mutex, time::Duration};

use tauri::{AppHandle, Manager, Url};
use time::OffsetDateTime;

const HOUR: i64 = 3_600_000;
const DAY: i64 = 24 * HOUR;

#[derive(Default, Clone, serde::Deserialize, serde::Serialize)]
struct Hour {
    sites: BTreeMap<String, u64>,
    focus: u64,
}

#[derive(Default)]
struct Tracker {
    hours: BTreeMap<i64, Hour>,
    site: Option<String>,
    foreground: bool,
    private: bool,
    since: Option<u64>,
    retention: i64,
    track: bool,
    changed: bool,
}

pub struct BrowsingTime {
    tracker: Mutex<Tracker>,
    path: PathBuf,
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Overview {
    today: i64,
    today_focus_ms: u64,
    days: Vec<Day>,
}

#[derive(Default, serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct Day {
    day: i64,
    hours_ms: Vec<u64>,
    focus_ms: u64,
    sites: BTreeMap<String, u64>,
}

fn local_ms() -> i64 {
    #[cfg(windows)]
    {
        let local = unsafe { windows::Win32::System::SystemInformation::GetLocalTime() };
        if let Ok(month) = time::Month::try_from(local.wMonth as u8) {
            if let Ok(date) =
                time::Date::from_calendar_date(local.wYear.into(), month, local.wDay as u8)
            {
                if let Ok(clock) = time::Time::from_hms_milli(
                    local.wHour as u8,
                    local.wMinute as u8,
                    local.wSecond as u8,
                    local.wMilliseconds,
                ) {
                    return (date.with_time(clock).assume_utc().unix_timestamp_nanos() / 1_000_000)
                        as i64;
                }
            }
        }
    }
    (OffsetDateTime::now_utc().unix_timestamp_nanos() / 1_000_000) as i64
}

fn awake_ms() -> u64 {
    #[cfg(windows)]
    {
        let mut ticks = 0;
        if unsafe {
            windows::Win32::System::WindowsProgramming::QueryUnbiasedInterruptTime(&mut ticks)
        }
        .as_bool()
        {
            return ticks / 10_000;
        }
    }
    static START: std::sync::OnceLock<std::time::Instant> = std::sync::OnceLock::new();
    START
        .get_or_init(std::time::Instant::now)
        .elapsed()
        .as_millis() as u64
}

fn buckets(end: i64, elapsed: u64, mut add: impl FnMut(i64, u64)) {
    let mut from = end - elapsed as i64;
    while from < end {
        let hour = from.div_euclid(HOUR);
        let to = end.min((hour + 1) * HOUR);
        add(hour, (to - from) as u64);
        from = to;
    }
}

impl Tracker {
    fn checkpoint(&mut self, now: u64, wall: i64) {
        if let (Some(since), Some(site)) = (self.since, &self.site) {
            let elapsed = now.saturating_sub(since);
            buckets(wall, elapsed, |hour, ms| {
                *self
                    .hours
                    .entry(hour)
                    .or_default()
                    .sites
                    .entry(site.clone())
                    .or_default() += ms;
                self.changed = true;
            });
            self.since = Some(now);
        }
    }

    fn active(&self) -> bool {
        self.track && self.foreground && !self.private && self.site.is_some()
    }

    fn prune(&mut self, wall: i64) {
        let cutoff = (wall.div_euclid(DAY) - self.retention + 1) * 24;
        self.hours.retain(|hour, _| {
            let keep = *hour >= cutoff;
            self.changed |= !keep;
            keep
        });
    }
}

impl BrowsingTime {
    pub fn open(path: PathBuf) -> Self {
        let hours = fs::read(&path)
            .ok()
            .and_then(|bytes| serde_json::from_slice(&bytes).ok())
            .unwrap_or_default();
        Self {
            tracker: Mutex::new(Tracker {
                retention: 90,
                hours,
                ..Tracker::default()
            }),
            path,
        }
    }

    pub fn flush(&self) {
        let Ok(mut tracker) = self.tracker.lock() else {
            return;
        };
        let wall = local_ms();
        tracker.checkpoint(awake_ms(), wall);
        tracker.prune(wall);
        if tracker.changed {
            let tmp = self.path.with_extension("tmp");
            let save = || -> std::io::Result<()> {
                fs::write(&tmp, serde_json::to_vec(&tracker.hours)?)?;
                fs::rename(tmp, &self.path)
            };
            match save() {
                Ok(()) => tracker.changed = false,
                Err(error) => eprintln!("Could not save browsing time: {error}"),
            }
        }
    }
}

pub fn observe(app: &AppHandle, state: &super::BrowserState) {
    let Some(time) = app.try_state::<BrowsingTime>() else {
        return;
    };
    let Some(tab) = state.tabs.iter().find(|tab| tab.id == state.active_id) else {
        return;
    };
    let site = (!tab.private && !state.failed.contains(&tab.id))
        .then(|| Url::parse(&tab.url).ok())
        .flatten()
        .filter(|url| matches!(url.scheme(), "http" | "https") && !super::focus::blocked(app, url))
        .and_then(|url| {
            url.host_str()
                .map(|host| host.trim_end_matches('.').to_owned())
        });
    if let Ok(mut tracker) = time.tracker.lock() {
        if tracker.site == site && tracker.private == tab.private {
            return;
        }
        let now = awake_ms();
        tracker.checkpoint(now, local_ms());
        tracker.site = site;
        tracker.private = tab.private;
        tracker.since = tracker.active().then_some(now);
    }
}

pub fn foreground(app: &AppHandle, foreground: bool) {
    let Some(time) = app.try_state::<BrowsingTime>() else {
        return;
    };
    if let Ok(mut tracker) = time.tracker.lock() {
        let now = awake_ms();
        tracker.checkpoint(now, local_ms());
        tracker.foreground = foreground;
        tracker.since = tracker.active().then_some(now);
    }
}

pub fn configure(app: &AppHandle, track: bool, retention: i64) -> Result<(), String> {
    if ![30, 90, 365].contains(&retention) {
        return Err("Choose a valid retention period.".into());
    }
    let time = app.state::<BrowsingTime>();
    {
        let mut tracker = time.tracker.lock().map_err(|e| e.to_string())?;
        let now = awake_ms();
        tracker.checkpoint(now, local_ms());
        tracker.track = track;
        tracker.retention = retention;
        tracker.since = tracker.active().then_some(now);
    }
    time.flush();
    Ok(())
}

pub fn schedule(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        loop {
            tokio::time::sleep(Duration::from_secs(60)).await;
            let owner = app.clone();
            let _ = tauri::async_runtime::spawn_blocking(move || {
                super::focus::checkpoint(&owner);
                owner.state::<BrowsingTime>().flush();
            })
            .await;
        }
    });
}

pub fn record_focus(app: &AppHandle, elapsed_ms: u64, ending_ago_ms: u64) {
    let Some(time) = app.try_state::<BrowsingTime>() else {
        return;
    };
    if let Ok(mut tracker) = time.tracker.lock() {
        buckets(local_ms() - ending_ago_ms as i64, elapsed_ms, |hour, ms| {
            tracker.hours.entry(hour).or_default().focus += ms;
            tracker.changed = true;
        });
    }
}

pub fn overview(app: &AppHandle, end: Option<i64>, days: i64) -> Result<Overview, String> {
    let today = local_ms().div_euclid(DAY);
    let time = app.state::<BrowsingTime>();
    if super::state::active_id(app).is_some_and(|id| super::state::private(app, id)) {
        return Ok(Overview {
            today,
            today_focus_ms: 0,
            days: Vec::new(),
        });
    }
    super::focus::checkpoint(app);
    let mut tracker = time.tracker.lock().map_err(|e| e.to_string())?;
    tracker.checkpoint(awake_ms(), local_ms());
    let end = end
        .unwrap_or(today)
        .clamp(today - tracker.retention + 1, today);
    let days = days.clamp(1, 7);
    let rows = (end - days + 1..=end)
        .map(|day| {
            let mut result = Day {
                day,
                hours_ms: vec![0; 24],
                ..Day::default()
            };
            for (hour, data) in tracker.hours.range(day * 24..(day + 1) * 24) {
                result.focus_ms += data.focus;
                for (site, ms) in &data.sites {
                    result.hours_ms[hour.rem_euclid(24) as usize] += ms;
                    *result.sites.entry(site.clone()).or_default() += ms;
                }
            }
            result
        })
        .collect();
    let today_focus_ms = tracker
        .hours
        .range(today * 24..(today + 1) * 24)
        .map(|(_, hour)| hour.focus)
        .sum();
    Ok(Overview {
        today,
        today_focus_ms,
        days: rows,
    })
}

#[test]
fn allocates_time_across_hour_and_day_boundaries() {
    let mut got = Vec::new();
    buckets(DAY + 500, 1_500, |hour, ms| got.push((hour, ms)));
    assert_eq!(got, [(23, 1_000), (24, 500)]);
}
