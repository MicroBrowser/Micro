//! Windows memory signals and renderer private commit. No page scripts or polling thread.
use super::{Activity, critical};
use std::{collections::HashMap, time::Instant};
use tauri::{AppHandle, Manager};
use webview2_com::{GetProcessExtendedInfosCompletedHandler, Microsoft::Web::WebView2::Win32::*};
use windows::{
    Win32::{
        Foundation::CloseHandle,
        System::{
            Memory::*,
            ProcessStatus::*,
            Threading::{OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION},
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

pub(super) fn pressure() -> Pressure {
    if critical() {
        return Pressure::Critical;
    }
    // Read both level-triggered Windows signals on the existing maintenance tick.
    let signalled = |kind| unsafe {
        let h = CreateMemoryResourceNotification(kind).ok()?;
        let mut on = BOOL::default();
        let result = QueryMemoryResourceNotification(h, &mut on);
        let _ = CloseHandle(h);
        result.ok().map(|_| on.as_bool())
    };
    match (
        signalled(LowMemoryResourceNotification),
        signalled(HighMemoryResourceNotification),
    ) {
        (Some(true), _) => Pressure::Critical,
        (Some(false), Some(false)) => Pressure::Warning,
        _ => Pressure::Normal,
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
