//! One profile-local total. No domains, URLs or request timestamps are stored.
use serde::{Deserialize, Serialize};
use std::{fs, io, path::PathBuf, sync::Mutex};

#[derive(Default, Copy, Clone, Serialize, Deserialize, PartialEq, Eq)]
struct Total {
    day: u32,
    count: u64,
}

struct Batch {
    value: Total,
    scheduled: bool,
}

pub(super) struct Daily {
    path: PathBuf,
    batch: Mutex<Batch>,
    saved: Mutex<Total>,
}

#[cfg(windows)]
pub(super) fn today() -> u32 {
    // GetLocalTime returns the local civil date, including DST changes.
    let time = unsafe { windows::Win32::System::SystemInformation::GetLocalTime() };
    u32::from(time.wYear) * 10000 + u32::from(time.wMonth) * 100 + u32::from(time.wDay)
}

impl Daily {
    pub(super) fn open(path: PathBuf) -> Self {
        let total = fs::read(&path)
            .ok()
            .and_then(|data| serde_json::from_slice(&data).ok())
            .unwrap_or_default();
        Self {
            path,
            batch: Mutex::new(Batch {
                value: total,
                scheduled: false,
            }),
            saved: Mutex::new(total),
        }
    }

    pub(super) fn count(&self, day: u32) -> u64 {
        let total = self.batch.lock().unwrap_or_else(|e| e.into_inner()).value;
        if total.day == day { total.count } else { 0 }
    }

    pub(super) fn record(&self, day: u32) -> bool {
        let mut batch = self.batch.lock().unwrap_or_else(|e| e.into_inner());
        let total = &mut batch.value;
        if total.day != day {
            *total = Total { day, count: 0 };
        }
        total.count = total.count.saturating_add(1);
        !std::mem::replace(&mut batch.scheduled, true)
    }

    pub(super) fn flush(&self) -> io::Result<()> {
        // Serialize writers without holding the request counter during I/O.
        let mut saved = self.saved.lock().unwrap_or_else(|e| e.into_inner());
        let total = {
            let mut batch = self.batch.lock().unwrap_or_else(|e| e.into_inner());
            batch.scheduled = false;
            batch.value
        };
        if total == *saved {
            return Ok(());
        }
        let tmp = self.path.with_extension("tmp");
        fs::write(&tmp, serde_json::to_vec(&total)?)?;
        fs::rename(tmp, &self.path)?;
        *saved = total;
        Ok(())
    }

    // One delayed save per burst, shared by every webview. The next block
    // schedules another save only after the previous batch has been taken.
    #[cfg(windows)]
    pub(super) fn blocked(self: &std::sync::Arc<Self>) {
        if !self.record(today()) {
            return;
        }
        let counter = self.clone();
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(std::time::Duration::from_secs(60)).await;
            let _ = tauri::async_runtime::spawn_blocking(move || {
                if let Err(error) = counter.flush() {
                    eprintln!("Could not save daily blocker count: {error}");
                }
            })
            .await;
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn restores_same_day_and_replaces_yesterday() {
        let path = std::env::temp_dir().join(format!("micro-{}.json", uuid::Uuid::new_v4()));
        let first = Daily::open(path.clone());
        assert!(first.record(20261231));
        assert!(!first.record(20261231));
        first.flush().unwrap();
        drop(first);
        let second = Daily::open(path.clone());
        assert_eq!(second.count(20261231), 2);
        assert!(second.record(20261231));
        assert_eq!(second.count(20261231), 3);
        assert_eq!(second.count(20270101), 0);
        second.record(20270101);
        second.flush().unwrap();
        let third = Daily::open(path.clone());
        assert_eq!(third.count(20270101), 1);
        assert_eq!(third.count(20261231), 0);
        fs::remove_file(path).unwrap();
    }

    #[test]
    fn corrupt_file_recovers_and_failed_save_can_retry() {
        let dir = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
        let path = dir.join("count.json");
        let total = Daily::open(path.clone());
        total.record(20260308);
        assert!(total.flush().is_err());
        fs::create_dir(&dir).unwrap();
        fs::write(&path, b"broken").unwrap();
        assert_eq!(Daily::open(path.clone()).count(20260308), 0);
        total.flush().unwrap();
        assert_eq!(Daily::open(path.clone()).count(20260308), 1);
        fs::remove_file(path).unwrap();
        fs::remove_dir(dir).unwrap();
    }
}
