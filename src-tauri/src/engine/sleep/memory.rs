//! Windows memory signals and renderer private commit. No page scripts or polling thread.
use super::{Activity, critical};
use std::{
    collections::HashMap,
    os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle},
    sync::{Arc, Mutex},
    time::Instant,
};
use tauri::{AppHandle, Manager};
use webview2_com::{GetProcessExtendedInfosCompletedHandler, Microsoft::Web::WebView2::Win32::*};
use windows::{
    Win32::{
        Foundation::{CloseHandle, HANDLE},
        System::{
            Memory::*,
            ProcessStatus::*,
            Threading::{
                CloseThreadpoolWait, CreateThreadpoolWait, OpenProcess,
                PROCESS_QUERY_LIMITED_INFORMATION, PTP_CALLBACK_INSTANCE, PTP_WAIT,
                SetThreadpoolWait, WaitForThreadpoolWaitCallbacks,
            },
        },
    },
    core::{BOOL, Interface},
};

#[derive(Clone, Copy, PartialEq, Eq, Default)]
pub(crate) enum Pressure {
    #[default]
    Normal,
    Warning,
    Critical,
}

struct Signals {
    low: OwnedHandle,
    high: OwnedHandle,
}

impl Signals {
    fn open() -> windows::core::Result<Self> {
        // SAFETY: each successful call transfers one fresh handle to OwnedHandle.
        let open = |kind| unsafe {
            CreateMemoryResourceNotification(kind).map(|h| OwnedHandle::from_raw_handle(h.0))
        };
        Ok(Self {
            low: open(LowMemoryResourceNotification)?,
            high: open(HighMemoryResourceNotification)?,
        })
    }

    fn read(&self) -> windows::core::Result<Pressure> {
        let on = |h: &OwnedHandle| {
            let mut value = BOOL::default();
            // SAFETY: both handles remain owned throughout this query.
            unsafe { QueryMemoryResourceNotification(HANDLE(h.as_raw_handle()), &mut value) }
                .map(|()| value.as_bool())
        };
        Ok(if on(&self.low)? {
            Pressure::Critical
        } else if on(&self.high)? {
            Pressure::Normal
        } else {
            Pressure::Warning
        })
    }
}

struct Watch {
    signals: Signals,
    wait: PTP_WAIT,
    // The thread pool borrows this stable allocation until Drop drains callbacks.
    _sender: Arc<tauri::async_runtime::Sender<()>>,
    waiting_for_recovery: bool,
}

struct Monitor(Mutex<Option<Watch>>);

unsafe extern "system" fn notify(
    _: PTP_CALLBACK_INSTANCE,
    context: *mut std::ffi::c_void,
    _: PTP_WAIT,
    _: u32,
) {
    // SAFETY: Watch owns the sender and joins callbacks before freeing it.
    let sender = unsafe { &*context.cast::<tauri::async_runtime::Sender<()>>() };
    let _ = sender.try_send(());
}

impl Watch {
    fn arm(&mut self, low: bool) {
        // The signals stay set. Waiting again on the current level would spin.
        let next = if low {
            &self.signals.high
        } else {
            &self.signals.low
        };
        self.waiting_for_recovery = low;
        // SAFETY: both handles outlive the registered wait.
        unsafe { SetThreadpoolWait(self.wait, Some(HANDLE(next.as_raw_handle())), None) };
    }
}

impl Drop for Watch {
    fn drop(&mut self) {
        // SAFETY: disarm before draining. The callback only posts to the channel.
        unsafe {
            SetThreadpoolWait(self.wait, None, None);
            WaitForThreadpoolWaitCallbacks(self.wait, true);
            CloseThreadpoolWait(self.wait);
        }
    }
}

pub(crate) fn start(app: &AppHandle) {
    let Ok(signals) = Signals::open() else { return };
    let (tx, mut rx) = tauri::async_runtime::channel::<()>(1);
    let sender = Arc::new(tx);
    // SAFETY: the sender stays alive until the wait is closed.
    let Ok(wait) = (unsafe {
        CreateThreadpoolWait(
            Some(notify),
            Some(Arc::as_ptr(&sender).cast_mut().cast()),
            None,
        )
    }) else {
        return;
    };
    let mut watch = Watch {
        signals,
        wait,
        _sender: sender,
        waiting_for_recovery: false,
    };
    watch.arm(false);
    app.manage(Monitor(Mutex::new(Some(watch))));
    let owner = app.clone();
    tauri::async_runtime::spawn(async move {
        while rx.recv().await.is_some() {
            let app = owner.clone();
            if owner.run_on_main_thread(move || on_signal(&app)).is_err() {
                break;
            }
        }
    });
}

pub(crate) fn stop(app: &AppHandle) {
    if let Some(monitor) = app.try_state::<Monitor>() {
        if let Ok(mut watch) = monitor.0.lock() {
            watch.take();
        }
    }
}

fn read_watch(app: &AppHandle, delivered: bool) -> Option<Pressure> {
    let monitor = app.try_state::<Monitor>()?;
    let mut slot = monitor.0.lock().ok()?;
    let watch = slot.as_mut()?;
    let level = watch.signals.read().ok()?;
    let low = level == Pressure::Critical;
    if delivered || low != watch.waiting_for_recovery {
        watch.arm(low);
    }
    Some(level)
}

impl super::Tracker {
    fn pressure_changed(&mut self, level: Pressure) -> bool {
        let previous = std::mem::replace(&mut self.pressure, level);
        if level != Pressure::Critical {
            self.signal_trim = None;
            return false;
        }
        previous != level && self.policy.is_some()
    }

    pub(super) fn trimmed_since_tick(&mut self, level: Pressure) -> bool {
        self.pressure = level;
        self.signal_trim
            .take()
            .is_some_and(|at| level == Pressure::Critical && at.elapsed().as_secs() < 30)
    }
}

fn on_signal(app: &AppHandle) {
    let Some(level) = read_watch(app, true) else {
        return;
    };
    let activity = app.state::<Activity>();
    let Ok(mut tracker) = activity.0.lock() else {
        return;
    };
    // A tick may have handled the transition while the callback was queued.
    if !tracker.pressure_changed(level) {
        return;
    }
    drop(tracker);
    if super::super::downloads::busy(app) {
        return;
    }
    match super::residency::trim(app, level) {
        Ok(()) => {
            if let Ok(mut tracker) = activity.0.lock() {
                tracker.signal_trim = Some(Instant::now());
            }
        }
        Err(error) => eprintln!("Reclaiming background tabs: {error}"),
    }
}

pub(super) fn pressure(app: &AppHandle) -> Pressure {
    // Keep the maintenance path for intermediate pressure and unsupported waits.
    let level = read_watch(app, false)
        .or_else(|| Signals::open().and_then(|signals| signals.read()).ok())
        .unwrap_or_default();
    if critical() {
        Pressure::Critical
    } else {
        level
    }
}

fn committed(pid: u32) -> Option<u64> {
    let mut info = PROCESS_MEMORY_COUNTERS_EX::default();
    info.cb = std::mem::size_of_val(&info) as u32;
    // SAFETY: query rights only. The extended structure starts with the base counters.
    unsafe {
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
        let result = GetProcessMemoryInfo(handle, std::ptr::from_mut(&mut info).cast(), info.cb);
        let _ = CloseHandle(handle);
        result.ok()?;
    }
    Some(info.PrivateUsage as u64)
}

fn renderer(item: ICoreWebView2ProcessExtendedInfo) -> Option<(u32, u32)> {
    // Only attribute a process with a single main frame. Never charge a shared
    // renderer's entire memory to each tab. Keep the collection alive during iteration.
    unsafe {
        let process = item.ProcessInfo().ok()?;
        let mut kind = Default::default();
        process.Kind(&mut kind).ok()?;
        if kind != COREWEBVIEW2_PROCESS_KIND_RENDERER {
            return None;
        }
        let mut pid = 0;
        process.ProcessId(&mut pid).ok()?;
        let frames = item.AssociatedFrameInfos().ok()?;
        let iter = frames.GetIterator().ok()?;
        let mut more = BOOL::default();
        iter.HasCurrent(&mut more).ok()?;
        if !more.as_bool() {
            return None;
        }
        let frame = iter
            .GetCurrent()
            .ok()?
            .cast::<ICoreWebView2FrameInfo2>()
            .ok()?;
        iter.MoveNext(&mut more).ok()?;
        if more.as_bool() || frame.ParentFrameInfo().is_ok() {
            return None;
        }
        let mut id = 0;
        frame.FrameId(&mut id).ok()?;
        Some((id, pid.try_into().ok()?))
    }
}

fn needs_sample(t: &super::Tracker, id: u32, min_idle: u64) -> bool {
    !t.visible.contains(&id)
        && !t.deferred.contains(&id)
        && !(t.asleep.contains(&id) && t.samples.contains_key(&id))
        && t.last
            .get(&id)
            .is_some_and(|at| at.elapsed().as_secs() >= min_idle)
}

pub(super) fn sample(app: &AppHandle) {
    let activity = app.state::<Activity>();
    let Ok(mut t) = activity.0.lock() else { return };
    if t.sampled.is_some_and(|at| at.elapsed().as_secs() < 29) {
        return;
    }
    // Sample one maintenance tick before the first size-based pause decision.
    let min_idle = if t
        .policy
        .as_ref()
        .is_some_and(|p| p.preference == "balanced")
    {
        30
    } else {
        90
    };
    // Restrict process queries to the requested frames, even when an environment
    // also contains visible pages or suspended pages with a cached measurement.
    let mut groups: HashMap<u32, HashMap<u32, u32>> = HashMap::new();
    for (&id, &(pid, frame)) in &t.frames {
        if needs_sample(&t, id, min_idle) {
            groups.entry(pid).or_default().insert(frame, id);
        }
    }
    if groups.is_empty() {
        return;
    }
    let now = Instant::now();
    t.sampled = Some(now);
    drop(t);
    for (pid, requested) in groups {
        let Some(&id) = requested.values().next() else {
            continue;
        };
        let Some(page) = app.get_webview(&super::tab_label(id)) else {
            continue;
        };
        let owner = app.clone();
        let _ = page.with_webview(move |native| {
            let Ok(env) = native.environment().cast::<ICoreWebView2Environment13>() else {
                return;
            };
            let done =
                GetProcessExtendedInfosCompletedHandler::create(Box::new(move |result, list| {
                    if result.is_err() {
                        return Ok(());
                    }
                    let Some(list) = list else { return Ok(()) };
                    let mut count = 0;
                    // SAFETY: use the completed snapshot on the WebView thread.
                    unsafe {
                        list.Count(&mut count)?;
                    }
                    let bytes: HashMap<_, _> = (0..count)
                        .filter_map(|i| renderer(unsafe { list.GetValueAtIndex(i) }.ok()?))
                        .filter_map(|(frame, renderer_pid)| {
                            let &id = requested.get(&frame)?;
                            Some((id, committed(renderer_pid)?))
                        })
                        .collect();
                    let state = owner.state::<Activity>();
                    if let Ok(mut tracker) = state.0.lock() {
                        if tracker.sampled != Some(now) {
                            return Ok(());
                        }
                        for (&frame, &id) in &requested {
                            if tracker.frames.get(&id) != Some(&(pid, frame))
                                || !needs_sample(&tracker, id, min_idle)
                            {
                                continue;
                            }
                            tracker.samples.remove(&id);
                            if let Some(&size) = bytes.get(&id) {
                                tracker.samples.insert(id, (now, size));
                            }
                        }
                    }
                    Ok(())
                }));
            unsafe {
                let _ = env.GetProcessExtendedInfos(&done);
            }
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn pressure_bursts_replace_at_most_one_tick_and_rearm_on_recovery() {
        let mut t = super::super::Tracker::default();
        t.policy = Some(super::super::Policy {
            enabled: true,
            minutes: 30,
            preference: "balanced".into(),
            exceptions: vec![],
        });
        assert!(t.pressure_changed(Pressure::Critical));
        t.signal_trim = Some(Instant::now());
        assert!(!t.pressure_changed(Pressure::Critical));
        assert!(t.trimmed_since_tick(Pressure::Critical));
        assert!(!t.trimmed_since_tick(Pressure::Critical));
        assert!(!t.pressure_changed(Pressure::Normal));
        assert!(t.pressure_changed(Pressure::Critical));
        t.signal_trim = Some(Instant::now());
        assert!(!t.pressure_changed(Pressure::Warning));
        assert!(!t.trimmed_since_tick(Pressure::Critical));
        assert!(!t.pressure_changed(Pressure::Critical));
    }

    #[test]
    fn windows_pressure_handles_can_be_queried() {
        let signals = Signals::open().unwrap();
        assert!(signals.read().is_ok());
    }

    #[test]
    fn suspended_samples_are_reused_only_until_wake() {
        let mut t = super::super::Tracker::default();
        let old = Instant::now() - std::time::Duration::from_secs(100);
        t.last.insert(1, old);
        t.asleep.insert(1);
        assert!(needs_sample(&t, 1, 30));
        t.samples.insert(1, (old, 42));
        assert!(!needs_sample(&t, 1, 30));
        assert_eq!(t.renderer_bytes(1), 42);
        t.asleep.remove(&1);
        assert_eq!(t.renderer_bytes(1), 0);
        assert!(needs_sample(&t, 1, 30));
        t.visible.push(1);
        assert!(!needs_sample(&t, 1, 30));
    }
}
