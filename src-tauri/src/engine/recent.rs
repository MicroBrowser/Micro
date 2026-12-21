use serde::{Deserialize, Serialize};
use std::{fs, path::PathBuf, sync::Mutex};
use tauri::{AppHandle, Url};

#[derive(Clone, Serialize, Deserialize)]
pub struct Visit {
    title: String,
    url: String,
    #[serde(default)]
    time: u64,
    visits: u32,
}

pub struct Recent {
    path: PathBuf,
    entries: Mutex<Vec<Visit>>,
}

pub fn now() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

fn remember(entries: &mut Vec<Visit>, url: &Url, title: &str) {
    if !matches!(url.scheme(), "http" | "https")
        || url.host_str() == Some(super::constants::INTERNAL_HOST)
        || !url.username().is_empty()
        || url.password().is_some()
        || url.as_str().len() > 2048
    {
        return;
    }
    let mut clean = url.clone();
    clean.set_fragment(None);
    if clean.query_pairs().any(|(key, _)| {
        matches!(
            key.to_ascii_lowercase().as_str(),
            "token" | "access_token" | "code" | "password" | "key" | "session"
        )
    }) {
        return;
    }
    let url = clean.to_string();
    let visits = entries
        .iter()
        .position(|e| e.url == url)
        .map(|i| entries.remove(i).visits)
        .unwrap_or(0)
        .saturating_add(1);
    entries.insert(
        0,
        Visit {
            url,
            title: title.chars().take(160).collect(),
            time: now(),
            visits,
        },
    );
    entries.truncate(250);
}

impl Recent {
    pub fn open(path: PathBuf) -> Self {
        let entries = fs::read(&path)
            .ok()
            .and_then(|bytes| serde_json::from_slice(&bytes).ok())
            .unwrap_or_default();
        Self {
            path,
            entries: Mutex::new(entries),
        }
    }
    pub fn list(&self) -> Result<Vec<Visit>, String> {
        self.entries
            .lock()
            .map(|entries| entries.clone())
            .map_err(|e| e.to_string())
    }
    pub fn forget(&self, urls: Vec<String>) -> Result<Vec<Visit>, String> {
        let mut entries = self.entries.lock().map_err(|e| e.to_string())?;
        let next: Vec<_> = entries
            .iter()
            .filter(|e| !urls.contains(&e.url))
            .cloned()
            .collect();
        fs::write(
            &self.path,
            serde_json::to_vec(&next).map_err(|e| e.to_string())?,
        )
        .map_err(|e| e.to_string())?;
        *entries = next.clone();
        Ok(next)
    }
    pub(super) fn import(&self, rows: Vec<(String, String, i64, u32)>) -> Result<usize, String> {
        use std::collections::HashSet;
        use std::io::Write;
        let mut entries = self.entries.lock().map_err(|e| e.to_string())?;
        let mut next = entries.clone();
        let mut seen: HashSet<_> = entries.iter().map(|e| e.url.clone()).collect();
        let mut candidates = Vec::new();
        for (url, title, time, visits) in rows {
            if next.len() >= 250 {
                break;
            }
            let Ok(url) = Url::parse(&url) else { continue };
            remember(&mut candidates, &url, &title);
            if let Some(mut visit) = candidates.pop()
                && seen.insert(visit.url.clone())
            {
                visit.time = time.clamp(0, now() as i64) as u64;
                visit.visits = visits.max(1);
                next.push(visit);
            }
        }
        let added = next.len() - entries.len();
        if added > 0 {
            next.sort_by_key(|v| std::cmp::Reverse(v.time));
            let mut file =
                tempfile::NamedTempFile::new_in(self.path.parent().ok_or("Invalid profile")?)
                    .map_err(|e| e.to_string())?;
            file.write_all(&serde_json::to_vec(&next).map_err(|e| e.to_string())?)
                .map_err(|e| e.to_string())?;
            file.persist(&self.path).map_err(|e| e.to_string())?;
            *entries = next;
        }
        Ok(added)
    }
    pub fn clear(&self) -> Result<(), String> {
        let mut entries = self.entries.lock().map_err(|e| e.to_string())?;
        fs::write(&self.path, b"[]").map_err(|e| e.to_string())?;
        entries.clear();
        Ok(())
    }
}

pub fn record(app: &AppHandle, id: u32, url: &Url) {
    let state = super::runtime_profile::scope(app).recent.clone();
    let Ok(tabs) = super::state::tabs(app) else {
        return;
    };
    let Some(tab) = tabs
        .iter()
        .find(|t| !t.private && t.id == id && t.url == url.as_str())
    else {
        return;
    };
    let Ok(mut entries) = state.entries.lock() else {
        return;
    };
    remember(&mut entries, url, &tab.title);
    if let Err(e) = fs::write(
        &state.path,
        serde_json::to_vec(&*entries).unwrap_or_default(),
    ) {
        eprintln!("save recent visits: {e}");
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn visits_are_bounded_and_deduplicated() {
        let mut items = vec![];
        for i in 0..260 {
            remember(
                &mut items,
                &format!("https://example.org/{i}").parse().unwrap(),
                "Page",
            );
        }
        remember(
            &mut items,
            &"https://example.org/15#part".parse().unwrap(),
            "Revisited",
        );
        assert_eq!(items.len(), 250);
        assert_eq!(items[0].visits, 2);
        assert_eq!(items[0].title, "Revisited");
    }
    #[test]
    fn omit_internal_and_sensitive_addresses() {
        let mut items = vec![];
        for address in [
            "micro://settings",
            "https://micro.internal/action",
            "https://example.org/?token=x",
            "https://a:b@example.org/",
        ] {
            remember(&mut items, &address.parse().unwrap(), "");
        }
        assert!(items.is_empty());
    }
}
