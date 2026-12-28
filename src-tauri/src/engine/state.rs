use std::{fs, path::PathBuf, sync::Mutex};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};

#[derive(Clone, Serialize, Deserialize)]
pub struct TabState {
    pub id: u32,
    #[serde(default)]
    pub space: u32,
    #[serde(default)]
    pub pinned: bool,
    #[serde(default)]
    pub private: bool,
    #[serde(default)]
    pub muted: bool,
    #[serde(skip_deserializing)]
    pub audible: bool,
    #[serde(default)]
    pub group: Option<u32>,
    pub title: String,
    pub url: String,
}

impl TabState {
    pub fn new(id: u32) -> Self {
        Self {
            id,
            space: 0,
            pinned: false,
            muted: false,
            audible: false,
            private: false,
            group: None,
            title: "New Tab".to_string(),
            url: String::new(),
        }
    }
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BrowserState {
    pub sequence: u64,
    pub icon_scope: u32,
    pub private_count: usize,
    pub can_return: bool,
    pub can_reopen: bool,
    #[serde(skip)]
    pub parked: Vec<u32>,
    pub spaces: Vec<Collection>,
    pub groups: Vec<Collection>,
    pub tabs: Vec<TabState>,
    pub active_id: u32,
    pub navigation: std::collections::HashMap<u32, [bool; 2]>,
    pub failed: Vec<u32>,
    pub failure_reasons: std::collections::HashMap<u32, super::webviews::FailureReason>,
    pub sleeping: Vec<u32>,
    pub split: Option<SplitView>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum SplitTarget {
    Webpage,
    Notes,
    Tasks,
    Tab(u32),
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SplitView {
    pub first_id: u32,
    pub second_id: u32,
    pub ratio: f64,
    #[serde(default)]
    pub orientation: SplitOrientation,
}

impl SplitView {
    fn resize(&mut self, target: &Self) -> bool {
        if self.first_id != target.first_id
            || self.second_id != target.second_id
            || self.orientation != target.orientation
            || !target.ratio.is_finite()
        {
            return false;
        }
        self.ratio = target.ratio.clamp(0.2, 0.8);
        true
    }
}

#[derive(Clone, Copy, Serialize, Deserialize, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum SplitOrientation {
    #[default]
    SideBySide,
    Stacked,
}

#[derive(Clone)]
struct ClosedTab {
    tab: TabState,
    index: usize,
    journey: Option<journey::Journey>,
}

const RECENTLY_CLOSED_LIMIT: usize = 16;

#[derive(Clone, Serialize, Deserialize)]
struct BrowserInner {
    #[serde(skip)]
    private_window: bool,
    #[serde(skip)]
    aside: Option<Box<BrowserInner>>,
    // A chain of foreground opens, not a global most-recently-used list.
    #[serde(skip)]
    openers: Vec<u32>,
    #[serde(skip)]
    recently_closed: Vec<ClosedTab>,
    #[serde(default)]
    journeys: std::collections::HashMap<u32, journey::Journey>,
    #[serde(default = "default_spaces")]
    spaces: Vec<Collection>,
    #[serde(default)]
    groups: Vec<Collection>,
    next_id: u32,
    tabs: Vec<TabState>,
    active_id: u32,
    #[serde(default)]
    split: Option<SplitView>,
}

// Only normal, replayable browser state can travel between devices.
pub(super) fn portable_session(raw: serde_json::Value) -> Result<serde_json::Value, String> {
    use std::collections::HashSet;
    let mut session = if raw.is_null() {
        BrowserInner::initial()
    } else {
        serde_json::from_value(raw).map_err(|_| "Invalid tab session")?
    };
    let mut ids = HashSet::new();
    let spaces: HashSet<_> = session.spaces.iter().map(|s| s.id).collect();
    let groups: HashSet<_> = session.groups.iter().map(|s| s.id).collect();
    if !session.is_valid()
        || !session.valid_hierarchy()
        || session.next_id > u32::MAX / 2
        || session.tabs.len() > 10000
        || session
            .spaces
            .iter()
            .chain(&session.groups)
            .any(|s| !ids.insert(s.id) || s.id >= session.next_id)
        || session.tabs.iter().any(|t| {
            t.private
                || !ids.insert(t.id)
                || !spaces.contains(&t.space)
                || t.group.is_some_and(|id| !groups.contains(&id))
        })
    {
        return Err("Invalid spaces, groups or tabs in backup.".into());
    }
    if let Some(pair) = &session.split {
        if session.tabs.iter().any(|t| {
            (t.id == pair.first_id || t.id == pair.second_id) && t.space != session.space()
        }) {
            return Err("Invalid split in backup.".into());
        }
    }
    for tab in &mut session.tabs {
        if !journey::safe(&tab.url) && super::tabs::internal(&tab.url).is_none() {
            tab.url.clear();
            tab.title = "New Tab".into();
        }
    }
    session.journeys.retain(|id, j| {
        session
            .tabs
            .iter()
            .any(|tab| tab.id == *id && j.valid(&tab.url))
    });
    serde_json::to_value(session).map_err(|e| e.to_string())
}

mod collections;
pub(crate) mod journey;
use collections::default_spaces;
pub use collections::{Collection, Organization, organize};

impl BrowserInner {
    // Both sessions share one native webview namespace. Never recycle an id,
    // even after the private session is destroyed.
    fn switch_session(&mut self, close: bool) -> Result<Vec<u32>, String> {
        if close && !self.private_window {
            return Err("No active private session".into());
        }
        let mut next = match self.aside.take() {
            Some(other) => *other,
            None if self.private_window => return Err("Standalone private window".into()),
            None => {
                let mut s = Self::initial();
                s.private_window = true;
                s.tabs.clear();
                s.next_id = self.next_id;
                s.blank(s.space());
                s
            }
        };
        next.next_id = next.next_id.max(self.next_id);
        let previous = std::mem::replace(self, next);
        if close {
            Ok(previous.tabs.into_iter().map(|t| t.id).collect())
        } else {
            self.aside = Some(Box::new(previous));
            Ok(Vec::new())
        }
    }

    fn space(&self) -> u32 {
        self.tabs
            .iter()
            .find(|t| t.id == self.active_id)
            .map_or(0, |t| t.space)
    }
    fn blank(&mut self, space: u32) {
        self.openers.clear();
        let id = self.next_id;
        self.next_id += 1;
        self.tabs.push(TabState {
            space,
            private: self.private_window,
            ..TabState::new(id)
        });
        self.active_id = id;
        self.split = None;
    }

    fn initial() -> Self {
        Self {
            private_window: false,
            aside: None,
            spaces: default_spaces(),
            groups: vec![],
            openers: Vec::new(),
            recently_closed: Vec::new(),
            journeys: Default::default(),
            next_id: 2,
            tabs: vec![TabState::new(1)],
            active_id: 1,
            split: None,
        }
    }

    fn is_valid(&self) -> bool {
        !self.tabs.is_empty()
            && self.tabs.iter().any(|tab| tab.id == self.active_id)
            && self.next_id > self.tabs.iter().map(|tab| tab.id).max().unwrap_or_default()
            && self.split.as_ref().is_none_or(|split| {
                split.first_id != split.second_id
                    && self.tabs.iter().any(|tab| tab.id == split.first_id)
                    && self.tabs.iter().any(|tab| tab.id == split.second_id)
                    && (0.2..=0.8).contains(&split.ratio)
            })
    }

    fn active_id(&self) -> u32 {
        self.active_id
    }

    fn snapshot(&self) -> BrowserState {
        // Allocate under the store lock, before asynchronous view queries or IPC.
        // Command results and events carrying the same snapshot share its number.
        use std::sync::atomic::{AtomicU64, Ordering};
        static SEQUENCE: AtomicU64 = AtomicU64::new(1);
        BrowserState {
            sequence: SEQUENCE.fetch_add(1, Ordering::Relaxed),
            icon_scope: 0,
            private_count: self
                .aside
                .as_ref()
                .filter(|s| s.private_window)
                .map_or(0, |s| s.tabs.len()),
            can_return: self.private_window && self.aside.is_some(),
            can_reopen: !self.recently_closed.is_empty(),
            parked: self
                .aside
                .iter()
                .flat_map(|s| s.tabs.iter().map(|t| t.id))
                .collect(),
            spaces: self.spaces.clone(),
            groups: self.groups.clone(),
            tabs: self.tabs.clone(),
            active_id: self.active_id,
            navigation: Default::default(),
            failed: Vec::new(),
            failure_reasons: Default::default(),
            sleeping: Vec::new(),
            split: self.split.clone(),
        }
    }

    fn add_tab(&mut self, title: String, url: String) -> u32 {
        self.openers.push(self.active_id);
        let id = self.next_id;
        self.next_id += 1;
        self.tabs.push(TabState {
            id,
            title,
            url,
            space: self.space(),
            private: self.private_window,
            pinned: false,
            muted: false,
            audible: false,
            group: None,
        });
        self.active_id = id;
        self.split = None;
        id
    }

    fn open_tab(&mut self, title: String, url: String, adjacent: bool) -> u32 {
        let source = self.active_id;
        let id = self.add_tab(title, url);
        if adjacent {
            if let Some(index) = self.tabs.iter().position(|tab| tab.id == source) {
                let mut new_tab = self.tabs.pop().expect("just added a tab");
                new_tab.group = self.tabs[index].group;
                self.tabs.insert(index + 1, new_tab);
            }
        }
        id
    }

    fn insert_restored_tab(&mut self, mut entry: ClosedTab) -> u32 {
        let id = self.next_id;
        self.next_id += 1;
        entry.tab.id = id;
        entry.tab.audible = false;
        if !self.spaces.iter().any(|space| space.id == entry.tab.space) {
            entry.tab.space = self.space();
            entry.tab.group = None;
        }
        entry.tab.group = entry
            .tab
            .group
            .filter(|id| self.groups.iter().any(|g| g.id == *id));
        self.tabs
            .insert(entry.index.min(self.tabs.len()), entry.tab);
        if let Some(journey) = entry.journey {
            self.journeys.insert(id, journey.without_webview());
        }
        self.openers.push(self.active_id);
        self.active_id = id;
        self.split = None;
        id
    }

    fn duplicate_tab(&mut self, id: u32) -> Option<u32> {
        let index = self.tabs.iter().position(|tab| tab.id == id)?;
        let tab = self.tabs[index].clone();
        if !duplicable_url(&tab.url) {
            return None;
        }
        Some(self.insert_restored_tab(ClosedTab {
            tab,
            index: index + 1,
            journey: self.journeys.get(&id).cloned(),
        }))
    }

    fn reopen_tab(&mut self) -> Option<u32> {
        let entry = self.recently_closed.pop()?;
        Some(self.insert_restored_tab(entry))
    }

    fn close_tab(&mut self, id: u32) {
        let Some(index) = self.tabs.iter().position(|tab| tab.id == id) else {
            return;
        };
        let was_active = self.active_id == id;
        let partner = self.split.as_ref().and_then(|split| {
            if split.first_id == id {
                Some(split.second_id)
            } else if split.second_id == id {
                Some(split.first_id)
            } else {
                None
            }
        });
        if partner.is_some() {
            self.split = None;
        }
        let tab = self.tabs.remove(index);
        let space = tab.space;
        let journey = self.journeys.remove(&id);
        if duplicable_url(&tab.url) || (!tab.private && super::tabs::internal(&tab.url).is_some()) {
            if self.recently_closed.len() == RECENTLY_CLOSED_LIMIT {
                self.recently_closed.remove(0);
            }
            self.recently_closed.push(ClosedTab {
                tab,
                index,
                journey,
            });
        }
        self.openers.retain(|&opener| opener != id);
        if was_active {
            let next = partner
                .or_else(|| self.openers.pop())
                .and_then(|next| self.tabs.iter().find(|t| t.id == next && t.space == space))
                .or_else(|| {
                    self.tabs
                        .iter()
                        .skip(index)
                        .chain(self.tabs.iter().take(index).rev())
                        .find(|t| t.space == space)
                });
            if let Some(next) = next {
                self.focus_tab(next.id);
            } else {
                self.blank(space);
            }
        }
        self.prune_groups();
    }

    fn activate_tab(&mut self, id: u32) {
        if self.tabs.iter().any(|tab| tab.id == id) {
            if self.active_id != id {
                self.openers.clear();
            }
            self.focus_tab(id);
        }
    }

    fn focus_tab(&mut self, id: u32) {
        if self
            .split
            .as_ref()
            .is_some_and(|split| split.first_id != id && split.second_id != id)
        {
            self.split = None;
        }
        self.active_id = id;
        if let Some(group) = self.tabs.iter().find(|t| t.id == id).and_then(|t| t.group) {
            let parent = self
                .groups
                .iter()
                .find(|g| g.id == group)
                .and_then(|g| g.parent);
            for g in &mut self.groups {
                if g.id == group || Some(g.id) == parent {
                    g.collapsed = false;
                }
            }
        }
    }

    fn can_split(&self, first_id: u32, second_id: u32) -> bool {
        let space = self.space();
        let find = |id| {
            self.tabs
                .iter()
                .find(|tab| tab.id == id && tab.space == space)
        };
        let (Some(first), Some(second)) = (find(first_id), find(second_id)) else {
            return false;
        };
        first_id != second_id
            && first.private == second.private
            && first.group == second.group
            && first.pinned == second.pinned
            && first.url != "micro://settings"
            && second.url != "micro://settings"
    }

    fn split_tabs(&mut self, first_id: u32, second_id: u32) -> bool {
        if !self.can_split(first_id, second_id) {
            return false;
        }
        self.openers.clear();
        self.activate_tab(second_id);
        self.split = Some(SplitView {
            first_id,
            second_id,
            ratio: 0.5,
            orientation: SplitOrientation::SideBySide,
        });
        self.active_id = second_id;
        true
    }

    // Create and pair in one snapshot so the current page never disappears.
    fn add_split(&mut self, source: u32, target: SplitTarget) -> Option<u32> {
        if self.active_id != source || self.split.is_some() {
            return None;
        }
        let current = self.tabs.iter().find(|t| t.id == source)?;
        if current.url == "micro://settings" {
            return None;
        }
        let (space, group, pinned) = (current.space, current.group, current.pinned);
        let second = match target {
            SplitTarget::Tab(id) => id,
            other => {
                let (title, url) = match other {
                    SplitTarget::Webpage => ("New Tab", ""),
                    SplitTarget::Notes if !current.private => ("Notes", "micro://notes"),
                    SplitTarget::Tasks if !current.private => ("Tasks", "micro://tasks"),
                    _ => return None,
                };
                if !url.is_empty() && current.url == url {
                    return None;
                }
                let existing = self.tabs.iter().find(|t| {
                    !url.is_empty()
                        && t.space == space
                        && t.url == url
                        && t.group == group
                        && t.pinned == pinned
                });
                if let Some(tab) = existing {
                    tab.id
                } else {
                    let id = self.add_tab(title.into(), url.into());
                    let tab = self.tab_mut(id)?;
                    tab.group = group;
                    tab.pinned = pinned;
                    if pinned || group.is_some() {
                        self.pack_groups();
                    }
                    id
                }
            }
        };
        self.split_tabs(source, second).then_some(second)
    }

    fn fill_split(&mut self, blank_id: u32, partner_id: u32, id: u32) -> bool {
        let Some(split) = &self.split else {
            return false;
        };
        // A queued click must never discard a tab that has since navigated.
        let pair = (split.first_id, split.second_id);
        let Some(blank) = self
            .tabs
            .iter()
            .position(|t| t.id == blank_id && t.url.is_empty())
        else {
            return false;
        };
        if (pair != (blank_id, partner_id) && pair != (partner_id, blank_id))
            || !self.can_split(partner_id, id)
            || !self.tabs.iter().any(|t| t.id == id && !t.url.is_empty())
            || !self
                .tabs
                .iter()
                .any(|t| t.id == partner_id && !t.url.is_empty())
        {
            return false;
        }
        self.split = Some(SplitView {
            first_id: if pair.0 == blank_id { id } else { partner_id },
            second_id: if pair.1 == blank_id { id } else { partner_id },
            ..split.clone()
        });
        // Consume the placeholder without adding it to recently closed tabs.
        self.tabs.remove(blank);
        self.openers.clear();
        self.focus_tab(id);
        true
    }

    fn unsplit(&mut self) {
        self.split = None;
    }

    fn reverse_split(&mut self) -> bool {
        let Some(split) = self.split.as_mut() else {
            return false;
        };
        std::mem::swap(&mut split.first_id, &mut split.second_id);
        true
    }

    fn set_split_orientation(&mut self, orientation: SplitOrientation) -> bool {
        let Some(split) = self.split.as_mut() else {
            return false;
        };
        split.orientation = orientation;
        true
    }

    fn tab_mut(&mut self, id: u32) -> Option<&mut TabState> {
        self.tabs
            .iter_mut()
            .chain(self.aside.iter_mut().flat_map(|s| s.tabs.iter_mut()))
            .find(|t| t.id == id)
    }

    fn set_url(&mut self, id: u32, url: String, title: String) {
        if let Some(tab) = self.tab_mut(id) {
            tab.url = url;
            tab.title = title;
        }
    }

    fn set_title(&mut self, id: u32, title: String) {
        if let Some(tab) = self.tab_mut(id) {
            tab.title = title;
        }
    }
}

pub struct BrowserStore {
    inner: Mutex<BrowserInner>,
    session_path: PathBuf,
    last_saved: Mutex<Option<Vec<u8>>>,
}

impl BrowserStore {
    pub fn open(session_path: PathBuf) -> Result<Self, String> {
        Self::open_resuming(session_path, false)
    }
    pub fn open_resuming(session_path: PathBuf, resume: bool) -> Result<Self, String> {
        let fresh =
            !resume && fs::read(session_path.with_file_name("startup")).is_ok_and(|v| v == b"new");
        let saved = match fs::read(&session_path) {
            Ok(bytes) => Some(bytes),
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => None,
            Err(error) => return Err(format!("read browser session: {error}")),
        };
        let mut inner = saved
            .as_deref()
            .and_then(|bytes| serde_json::from_slice::<BrowserInner>(bytes).ok())
            .filter(BrowserInner::is_valid)
            .unwrap_or_else(BrowserInner::initial);
        if fresh {
            let space = inner.space();
            inner.tabs.retain(|tab| tab.pinned);
            inner.blank(space);
        }
        if !inner.journeys.is_empty() {
            let urls: std::collections::HashMap<_, _> = inner
                .tabs
                .iter()
                .map(|tab| (tab.id, tab.url.as_str()))
                .collect();
            inner
                .journeys
                .retain(|id, h| urls.get(id).is_some_and(|url| h.valid(url)));
        }
        for tab in &mut inner.tabs {
            if let Some(title) = super::tabs::internal(&tab.url) {
                tab.title = title.into();
            } else if tab.url.starts_with("micro://") {
                // Retired internal pages should never open in a website webview.
                tab.url.clear();
                tab.title = "New Tab".into();
                inner.journeys.remove(&tab.id);
            }
        }
        inner.migrate_collections();
        Ok(Self {
            inner: Mutex::new(inner),
            session_path,
            last_saved: Mutex::new(saved),
        })
    }

    pub(super) fn next_view_id(&self) -> Result<u32, String> {
        Ok(self
            .inner
            .lock()
            .map_err(|error| error.to_string())?
            .next_id)
    }

    pub(super) fn reassign_view_ids(&self, first: u32) -> Result<(), String> {
        let mut inner = self.inner.lock().map_err(|error| error.to_string())?;
        let mut next = first.max(inner.next_id);
        let mut remapped = std::collections::HashMap::new();
        for tab in &mut inner.tabs {
            remapped.insert(tab.id, next);
            tab.id = next;
            next = next.checked_add(1).ok_or("Too many tab identifiers")?;
        }
        inner.active_id = remapped[&inner.active_id];
        if let Some(split) = &mut inner.split {
            split.first_id = remapped[&split.first_id];
            split.second_id = remapped[&split.second_id];
        }
        inner.journeys = std::mem::take(&mut inner.journeys)
            .into_iter()
            .filter_map(|(id, journey)| Some((*remapped.get(&id)?, journey)))
            .collect();
        inner.next_id = next;
        self.persist(&inner).map(|_| ())
    }

    pub fn make_private(&self) -> Result<(), String> {
        let mut inner = self.inner.lock().map_err(|e| e.to_string())?;
        inner.private_window = true;
        for tab in &mut inner.tabs {
            tab.private = true;
        }
        Ok(())
    }

    pub fn set_startup(&self, fresh: bool) -> Result<(), String> {
        let path = self.session_path.with_file_name("startup");
        let value = if fresh { "new" } else { "restore" };
        match fs::read(&path) {
            Ok(old) if old == value.as_bytes() => return Ok(()),
            // A missing preference already means restore on startup.
            Err(error) if !fresh && error.kind() == std::io::ErrorKind::NotFound => return Ok(()),
            _ => {}
        }
        fs::write(path, value).map_err(|e| e.to_string())
    }

    pub(super) fn restore_targets(&self) -> Result<Option<(u32, Vec<u32>)>, String> {
        let state = self.inner.lock().map_err(|e| e.to_string())?;
        // A first-run blank tab is already selected and has no native page.
        // A saved session may still need migration or a startup policy applied.
        if state.tabs.len() == 1
            && state.tabs[0].url.is_empty()
            && self.last_saved.lock().map_err(|e| e.to_string())?.is_none()
        {
            return Ok(None);
        }
        let pages = state
            .tabs
            .iter()
            .filter(|tab| tab.url.starts_with("https://") || tab.url.starts_with("http://"))
            .map(|tab| tab.id)
            .collect();
        Ok(Some((state.active_id, pages)))
    }

    fn persist(&self, inner: &BrowserInner) -> Result<bool, String> {
        if inner.private_window {
            return Ok(false);
        }
        let mut safe;
        let inner = if inner.tabs.iter().any(|t| t.private) {
            safe = inner.clone();
            for tab in inner.tabs.iter().filter(|t| t.private) {
                safe.close_tab(tab.id);
                safe.journeys.remove(&tab.id);
            }
            &safe
        } else {
            inner
        };
        let bytes = serde_json::to_vec(inner).map_err(|error| error.to_string())?;
        let mut last = self.last_saved.lock().map_err(|e| e.to_string())?;
        if last.as_ref() == Some(&bytes) {
            return Ok(false);
        }
        let temporary_path = self.session_path.with_extension("json.tmp");
        fs::write(&temporary_path, &bytes)
            .map_err(|error| format!("write browser session: {error}"))?;
        fs::rename(&temporary_path, &self.session_path)
            .map_err(|error| format!("replace browser session: {error}"))?;
        *last = Some(bytes);
        Ok(true)
    }
}

fn with_browser_store<R>(
    app: &AppHandle,
    action: impl FnOnce(&mut BrowserInner) -> R,
) -> Result<R, String> {
    let state = super::runtime_profile::scope(app).browser.clone();
    let mut store = state.inner.lock().map_err(|error| error.to_string())?;
    let before = store.tabs.len();
    let result = action(&mut store);
    if before != store.tabs.len() || store.tabs.len() == 1 {
        let ids = store
            .tabs
            .iter()
            .map(|t| t.id)
            .collect::<std::collections::HashSet<_>>();
        store.journeys.retain(|id, _| ids.contains(id));
    }
    if let Err(error) = state.persist(&store) {
        eprintln!("persist browser session: {error}");
    }
    Ok(result)
}

fn read_browser_store<R>(
    app: &AppHandle,
    action: impl FnOnce(&BrowserInner) -> R,
) -> Result<R, String> {
    let state = super::runtime_profile::scope(app).browser.clone();
    let store = state.inner.lock().map_err(|error| error.to_string())?;
    Ok(action(&store))
}

// Resize and clipping need just the visible pane IDs and their split geometry.
pub(super) struct PageLayout {
    pub active_id: u32,
    pub split: Option<SplitView>,
}

pub(super) fn page_layout(app: &AppHandle) -> Result<PageLayout, String> {
    read_browser_store(app, |store| PageLayout {
        active_id: store.active_id,
        split: store.split.clone(),
    })
}

// Visibility needs the tab list and split geometry, without the extra
// navigation, failure and sleep lookups used for shell notifications.
pub(super) fn visibility_snapshot(app: &AppHandle) -> Result<BrowserState, String> {
    read_browser_store(app, BrowserInner::snapshot)
}

pub(super) fn tab_url(app: &AppHandle, id: u32) -> Result<Option<String>, String> {
    read_browser_store(app, |store| {
        store
            .tabs
            .iter()
            .find(|tab| tab.id == id)
            .map(|tab| tab.url.clone())
    })
}

pub fn snapshot(app: &AppHandle) -> Result<BrowserState, String> {
    let scope = super::runtime_profile::scope(app);
    let mut snapshot = scope
        .browser
        .inner
        .lock()
        .map_err(|e| e.to_string())?
        .snapshot();
    snapshot.icon_scope = scope.icons.scope;
    snapshot.navigation = super::webviews::navigation(app)?;
    read_browser_store(app, |store| {
        for (&id, h) in &store.journeys {
            if let Some(flags) = h.flags() {
                snapshot.navigation.insert(id, flags);
            }
        }
    })?;
    snapshot.failure_reasons = super::webviews::failed_pages(app)?;
    snapshot.failed = snapshot.failure_reasons.keys().copied().collect();
    snapshot.sleeping = super::sleep::sleeping(app)?;
    Ok(snapshot)
}

pub fn emit(app: &AppHandle, state: &BrowserState) {
    // An event queued by a view from a previous profile cannot describe the new scope.
    if active_id(app) != Some(state.active_id) {
        return;
    }
    super::browsing_time::observe(app, state);
    let _ = app.emit("browser-state", state);
}

pub fn emit_snapshot(app: &AppHandle) {
    if let Ok(state) = snapshot(app) {
        emit(app, &state);
    }
}

pub fn active_id(app: &AppHandle) -> Option<u32> {
    read_browser_store(app, |store| store.active_id()).ok()
}

pub fn private(app: &AppHandle, id: u32) -> bool {
    read_browser_store(app, |s| {
        s.tabs.iter().find(|t| t.id == id).is_none_or(|t| t.private)
    })
    .unwrap_or(true)
}
pub fn switch_session(app: &AppHandle, close: bool) -> Result<Vec<u32>, String> {
    with_browser_store(app, |s| s.switch_session(close))?
}

pub fn add_tab(app: &AppHandle, title: String, url: String) -> Result<u32, String> {
    let adjacent = super::webviews::adjacent_tabs(app);
    with_browser_store(app, |store| store.open_tab(title, url, adjacent))
}

pub fn split_tabs(app: &AppHandle, first_id: u32, second_id: u32) -> Result<bool, String> {
    with_browser_store(app, |store| store.split_tabs(first_id, second_id))
}

pub fn add_split(app: &AppHandle, source: u32, target: SplitTarget) -> Result<Option<u32>, String> {
    with_browser_store(app, |store| store.add_split(source, target))
}

pub fn fill_split(
    app: &AppHandle,
    blank_id: u32,
    partner_id: u32,
    id: u32,
) -> Result<bool, String> {
    with_browser_store(app, |store| store.fill_split(blank_id, partner_id, id))
}

pub fn unsplit_tabs(app: &AppHandle) -> Result<(), String> {
    with_browser_store(app, |store| store.unsplit())
}

pub fn reverse_split(app: &AppHandle) -> Result<bool, String> {
    with_browser_store(app, |store| store.reverse_split())
}

pub(super) fn resize_split(
    app: &AppHandle,
    target: &SplitView,
    commit: bool,
) -> Result<PageLayout, String> {
    // Preview only the two bounds. Keep session writes and snapshots off the drag path.
    let mut layout = page_layout(app)?;
    if !layout
        .split
        .as_mut()
        .is_some_and(|pair| pair.resize(target))
    {
        return Err("The split has changed.".into());
    }
    if commit
        && !with_browser_store(app, |store| {
            store.split.as_mut().is_some_and(|pair| pair.resize(target))
        })?
    {
        return Err("The split has changed.".into());
    }
    Ok(layout)
}

pub fn set_split_orientation(
    app: &AppHandle,
    orientation: SplitOrientation,
) -> Result<bool, String> {
    with_browser_store(app, |store| store.set_split_orientation(orientation))
}

pub(super) fn duplicable_url(url: &str) -> bool {
    url.is_empty() || url.starts_with("https://") || url.starts_with("http://")
}

pub fn duplicate_tab(app: &AppHandle, id: u32) -> Result<Option<u32>, String> {
    with_browser_store(app, |store| store.duplicate_tab(id))
}

pub fn reopen_tab(app: &AppHandle) -> Result<Option<u32>, String> {
    with_browser_store(app, BrowserInner::reopen_tab)
}

pub(super) fn close_idle(app: &AppHandle, tab: &TabState) -> Result<bool, String> {
    with_browser_store(app, |store| {
        if store.active_id == tab.id
            || store
                .split
                .as_ref()
                .is_some_and(|s| s.first_id == tab.id || s.second_id == tab.id)
            || !store.tabs.iter().any(|t| {
                t.id == tab.id
                    && t.url == tab.url
                    && t.space == store.space()
                    && !t.private
                    && !t.pinned
                    && !t.audible
                    && t.group.is_none()
            })
        {
            return false;
        }
        store.close_tab(tab.id);
        true
    })
}

pub fn close_tab(app: &AppHandle, id: u32) -> Result<(), String> {
    with_browser_store(app, |store| store.close_tab(id))
}

pub fn activate_tab(app: &AppHandle, id: u32) -> Result<(), String> {
    with_browser_store(app, |store| store.activate_tab(id))
}

pub fn set_url(app: &AppHandle, id: u32, url: String, title: String) -> Result<(), String> {
    with_browser_store(app, |store| store.set_url(id, url, title))
}

pub fn set_title(app: &AppHandle, id: u32, title: String) -> Result<(), String> {
    with_browser_store(app, |store| store.set_title(id, title))
}

pub fn audio(app: &AppHandle, id: u32, audible: Option<bool>, muted: Option<bool>) {
    let store = super::runtime_profile::scope(app).browser.clone();
    let Ok(mut inner) = store.inner.lock() else {
        return;
    };
    let Some(tab) = inner.tab_mut(id) else {
        return;
    };
    let next = (audible.unwrap_or(tab.audible), muted.unwrap_or(tab.muted));
    if (tab.audible, tab.muted) == next {
        return;
    }
    (tab.audible, tab.muted) = next;
    if muted.is_some() {
        let _ = store.persist(&inner);
    }
    drop(inner);
    emit_snapshot(app)
}

pub(super) fn page_privacy(app: &AppHandle, id: u32, url: &str) -> Option<bool> {
    read_browser_store(app, |store| {
        store
            .tabs
            .iter()
            .find(|tab| tab.id == id && tab.url == url)
            .map(|tab| tab.private)
    })
    .ok()
    .flatten()
}

pub fn tabs(app: &AppHandle) -> Result<Vec<TabState>, String> {
    read_browser_store(app, |store| store.tabs.clone())
}

#[cfg(test)]
mod session_tests {
    #[test]
    fn resize_limits_and_stale_targets() {
        let mut pair = super::SplitView {
            first_id: 1,
            second_id: 2,
            ratio: 0.5,
            orientation: Default::default(),
        };
        let mut target = pair.clone();
        for (ratio, expected) in [(-0.1, 0.2), (1.2, 0.8)] {
            target.ratio = ratio;
            assert!(pair.resize(&target));
            assert_eq!(pair.ratio, expected);
        }
        target.ratio = 0.6;
        target.orientation = super::SplitOrientation::Stacked;
        assert!(!pair.resize(&target));
        target.orientation = Default::default();
        target.second_id = 3;
        assert!(!pair.resize(&target));
        assert_eq!(pair.ratio, 0.8);
    }

    #[test]
    fn adjacent_open_preserves_group_and_default_appends() {
        let mut b = BrowserInner::initial();
        let first = b.active_id;
        let tail = b.add_tab("Tail".into(), String::new());
        b.active_id = first;
        b.tabs[0].group = Some(5);
        let next = b.open_tab("Related".into(), String::new(), true);
        assert_eq!(b.tabs[1].id, next);
        assert_eq!(b.tabs[1].group, Some(5));
        assert_eq!(b.active_id, next);
        let last = b.open_tab("Other".into(), String::new(), false);
        assert_eq!(b.tabs[2].id, tail);
        assert_eq!(b.tabs[3].id, last);
        assert_eq!(b.tabs[3].group, None);
    }

    #[test]
    fn add_split_pairs_tools_and_reuses_open_notes_without_replacing_a_split() {
        use super::SplitTarget::*;
        let mut b = BrowserInner::initial();
        let blank = b.active_id;
        let notes = b.add_split(blank, Notes).unwrap();
        assert_eq!(b.tab_mut(notes).unwrap().url, "micro://notes");
        assert!(b.add_split(notes, Tasks).is_none());
        assert_eq!(b.tabs.len(), 2);
        b.unsplit();
        let page = b.add_tab("Page".into(), "https://example.org".into());
        assert!(b.add_split(blank, Webpage).is_none());
        assert_eq!(b.add_split(page, Notes), Some(notes));
        assert_eq!(b.tabs.len(), 3);
        b.unsplit();
        assert_eq!(b.add_split(notes, Tab(page)), Some(page));
        b.unsplit();
        let tasks = b.add_split(page, Tasks).unwrap();
        b.close_tab(tasks);
        assert_eq!(b.active_id, page);
        assert!(b.split.is_none());
        b.tab_mut(page).unwrap().pinned = true;
        let next = b.add_split(page, Webpage).unwrap();
        assert!(b.tab_mut(next).unwrap().pinned);
        assert!(b.is_valid());
    }

    #[test]
    fn add_split_keeps_private_browsing_separate() {
        use super::SplitTarget::*;
        let mut b = BrowserInner::initial();
        b.private_window = true;
        let id = b.add_tab("Private".into(), String::new());
        assert!(b.add_split(id, Notes).is_none());
        assert!(b.add_split(id, Tasks).is_none());
        assert!(b.add_split(id, Tab(1)).is_none());
        let next = b.add_split(id, Webpage).unwrap();
        assert!(b.tab_mut(next).unwrap().private);
    }

    #[test]
    fn fill_split_preserves_layout_and_consumes_only_the_placeholder() {
        for reversed in [false, true] {
            let mut b = BrowserInner::initial();
            let blank = b.active_id;
            let a = b.add_tab("A".into(), "https://a.test".into());
            let other = b.add_tab("B".into(), "https://b.test".into());
            assert!(b.split_tabs(a, blank));
            if reversed {
                b.reverse_split();
            }
            b.set_split_orientation(super::SplitOrientation::Stacked);
            let pair = b.split.as_mut().unwrap();
            let mut target = pair.clone();
            target.ratio = 0.36;
            assert!(pair.resize(&target));
            b.activate_tab(a);
            assert!(b.fill_split(blank, a, other));
            assert!(!b.fill_split(blank, a, other));
            let pair = b.split.unwrap();
            let expected = if reversed { (other, a) } else { (a, other) };
            assert_eq!((pair.first_id, pair.second_id), expected);
            assert!(matches!(pair.orientation, super::SplitOrientation::Stacked));
            assert_eq!(pair.ratio, 0.36);
            assert_eq!(b.active_id, other);
            assert_eq!(
                b.tabs.iter().map(|t| t.id).collect::<Vec<_>>(),
                vec![a, other]
            );
            assert!(b.recently_closed.is_empty());
        }
    }

    #[test]
    fn fill_split_rejects_stale_or_incompatible_choices() {
        let mut b = BrowserInner::initial();
        let blank = b.active_id;
        let a = b.add_tab("A".into(), "https://a.test".into());
        let other = b.add_tab("B".into(), "https://b.test".into());
        assert!(b.split_tabs(a, blank));
        assert!(!b.fill_split(blank, other, a));
        assert!(!b.fill_split(blank, a, a));
        assert!(!b.fill_split(blank, a, blank));
        b.tab_mut(other).unwrap().pinned = true;
        assert!(!b.fill_split(blank, a, other));
        b.tab_mut(other).unwrap().pinned = false;
        b.tab_mut(blank).unwrap().url = "https://new.test".into();
        assert!(!b.fill_split(blank, a, other));
        assert_eq!(b.tabs.len(), 3);
        assert_eq!(b.split.unwrap().second_id, blank);
    }

    #[test]
    fn snapshots_order_selection_even_when_a_tab_is_reselected() {
        let mut store = BrowserInner::initial();
        let first = store.snapshot();
        store.add_tab("Other".into(), String::new());
        let second = store.snapshot();
        store.activate_tab(first.active_id);
        let back = store.snapshot();
        assert_eq!(first.active_id, back.active_id);
        assert!(first.sequence < second.sequence && second.sequence < back.sequence);
        assert_eq!(back.clone().sequence, back.sequence);
    }

    #[test]
    fn closing_a_library_tab_makes_reopen_available() {
        let mut store = BrowserInner::initial();
        let library = store.add_tab("Bookmarks".into(), "micro://bookmarks".into());
        store.close_tab(library);
        assert!(store.snapshot().can_reopen);
        let id = store.reopen_tab().unwrap();
        assert!(
            store
                .tabs
                .iter()
                .any(|t| t.id == id && t.url == "micro://bookmarks")
        );
        assert!(!store.snapshot().can_reopen);
    }

    #[test]
    fn duplicate_and_reopen_keep_a_distinct_tab_in_order() {
        let mut store = BrowserInner::initial();
        let source = store.add_tab("Docs".into(), "https://example.com/".into());
        let tail = store.add_tab("Other".into(), "https://example.org/".into());
        let duplicate = store.duplicate_tab(source).unwrap();
        assert_ne!(source, duplicate);
        assert_eq!(store.active_id, duplicate);
        assert_eq!(store.tabs[2].url, store.tabs[1].url);
        assert_eq!(store.tabs[3].id, tail);

        store.close_tab(duplicate);
        assert!(store.snapshot().can_reopen);
        let reopened = store.reopen_tab().unwrap();
        assert_ne!(reopened, duplicate);
        assert_eq!(store.tabs[2].id, reopened);
        assert_eq!(store.tabs[2].title, "Docs");
        assert!(!store.snapshot().can_reopen);
    }

    #[test]
    fn recently_closed_tabs_stay_in_their_browsing_session() {
        let mut store = BrowserInner::initial();
        let regular = store.add_tab("Regular".into(), "https://example.com/".into());
        store.close_tab(regular);
        store.switch_session(false).unwrap();
        assert!(store.reopen_tab().is_none());
        let private = store.add_tab("Private".into(), "https://example.org/".into());
        store.close_tab(private);
        store.switch_session(true).unwrap();
        let reopened = store.reopen_tab().unwrap();
        assert_eq!(
            store
                .tabs
                .iter()
                .find(|tab| tab.id == reopened)
                .unwrap()
                .title,
            "Regular"
        );
        assert!(store.reopen_tab().is_none());
    }

    #[test]
    fn switching_preserves_regular_tabs_and_isolates_private_data() {
        let mut s = BrowserInner::initial();
        s.add_tab("Regular".into(), "https://example.com".into());
        s.switch_session(false).unwrap();
        let id = s.add_tab("Secret".into(), "https://secret.test".into());
        assert!(s.tabs.iter().all(|t| t.private && t.id > 2));
        s.switch_session(false).unwrap();
        assert_eq!(s.snapshot().private_count, 2);
        assert!(!serde_json::to_string(&s).unwrap().contains("Secret"));
        let regular = s.add_tab("Regular".into(), String::new());
        assert!(regular > id);
        s.switch_session(false).unwrap();
        assert_eq!(s.active_id, id);
        assert_eq!(s.switch_session(true).unwrap().len(), 2);
        assert_eq!(s.active_id, regular);
        assert!(s.aside.is_none());
    }

    #[test]
    fn retired_internal_tabs_restore_as_blank_without_losing_neighbors() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("session.json");
        let mut session = BrowserInner::initial();
        session.add_tab("Tasks".into(), "micro://tasks".into());
        let active = session.add_tab("Retired".into(), "micro://retired".into());
        fs::write(&path, serde_json::to_vec(&session).unwrap()).unwrap();

        let store = BrowserStore::open(path).unwrap();
        let restored = store.inner.lock().unwrap();
        assert_eq!(restored.active_id, active);
        assert_eq!(restored.tabs[1].url, "micro://tasks");
        assert!(restored.tabs[2].url.is_empty());
        assert_eq!(restored.tabs[2].title, "New Tab");
    }

    #[test]
    fn unchanged_sessions_skip_disk_writes_and_failed_writes_can_retry() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("session.json");
        let store = BrowserStore::open(path.clone()).unwrap();
        let mut session = BrowserInner::initial();
        assert!(store.persist(&session).unwrap());
        assert!(!store.persist(&session).unwrap());
        let reopened = BrowserStore::open(path.clone()).unwrap();
        assert!(!reopened.persist(&reopened.inner.lock().unwrap()).unwrap());
        session.set_title(1, "Changed".into());
        let blocked = path.with_extension("json.tmp");
        fs::create_dir(&blocked).unwrap();
        assert!(store.persist(&session).is_err());
        fs::remove_dir(&blocked).unwrap();
        assert!(store.persist(&session).unwrap());
        assert!(!store.persist(&session).unwrap());
    }

    #[test]
    fn private_windows_never_restore_or_write_tabs() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("session.json");
        let store = BrowserStore::open(path.clone()).unwrap();
        store.make_private().unwrap();
        let mut state = store.inner.lock().unwrap();
        let id = state.add_tab("Secret".into(), "https://example.org/secret".into());
        assert!(state.tabs.iter().all(|t| t.private));
        store.persist(&state).unwrap();
        assert!(!path.exists());
        state.close_tab(id);
        state.close_tab(1);
        assert!(state.tabs.iter().all(|t| t.private));
    }

    #[test]
    fn quick_lookups_return_to_their_openers_even_after_navigation() {
        let mut b = BrowserInner::initial();
        b.blank(0);
        b.blank(0);
        b.activate_tab(2);
        let lookup = b.add_tab("New Tab".into(), String::new());
        b.activate_tab(lookup);
        b.set_url(lookup, "https://example.org/".into(), "Lookup".into());
        let nested = b.add_tab("Nested".into(), String::new());
        b.close_tab(nested);
        assert_eq!(b.active_id, lookup);
        b.close_tab(lookup);
        assert_eq!(b.active_id, 2);
    }

    #[test]
    fn explicit_selection_and_restart_forget_temporary_openers() {
        let mut b = BrowserInner::initial();
        b.blank(0);
        b.activate_tab(1);
        let lookup = b.add_tab("New Tab".into(), String::new());
        let mut restored: BrowserInner =
            serde_json::from_slice(&serde_json::to_vec(&b).unwrap()).unwrap();
        restored.close_tab(lookup);
        assert_eq!(restored.active_id, 2);
        b.activate_tab(2);
        b.activate_tab(lookup);
        b.close_tab(lookup);
        assert_eq!(b.active_id, 2);
    }

    #[test]
    fn closing_the_opener_in_background_keeps_focus_and_uses_a_neighbor() {
        let mut b = BrowserInner::initial();
        b.blank(0);
        b.activate_tab(1);
        let lookup = b.add_tab("New Tab".into(), String::new());
        b.close_tab(1);
        assert_eq!(b.active_id, lookup);
        b.close_tab(lookup);
        assert_eq!(b.active_id, 2);
    }

    use super::*;
    #[test]
    fn first_launch_keeps_defaults_in_memory_until_a_change() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("browser-session.json");
        let store = BrowserStore::open(path.clone()).unwrap();
        assert_eq!(store.restore_targets().unwrap(), None);
        store.set_startup(false).unwrap();
        assert!(!dir.path().join("startup").exists());
        assert!(!path.exists());
        store.set_startup(true).unwrap();
        assert_eq!(fs::read(dir.path().join("startup")).unwrap(), b"new");
        store.set_startup(false).unwrap();
        let mut state = BrowserInner::initial();
        let page = state.add_tab("Saved".into(), "https://example.org".into());
        store.persist(&state).unwrap();
        let saved = BrowserStore::open(path).unwrap();
        assert_eq!(saved.restore_targets().unwrap(), Some((page, vec![page])));
    }

    #[test]
    fn fresh_start_keeps_only_pins_and_a_blank_tab() {
        let path = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
        fs::create_dir_all(&path).unwrap();
        let session = path.join("session.json");
        let mut b = BrowserInner::initial();
        b.tabs[0].pinned = true;
        b.add_tab("Discard".into(), "https://example.org".into());
        fs::write(&session, serde_json::to_vec(&b).unwrap()).unwrap();
        fs::write(path.join("startup"), b"new").unwrap();
        let restored = BrowserStore::open(session.clone())
            .unwrap()
            .inner
            .into_inner()
            .unwrap();
        assert_eq!(restored.tabs.len(), 2);
        assert!(restored.tabs[0].pinned);
        assert_eq!(restored.active_id, restored.tabs[1].id);
        assert!(restored.tabs[1].url.is_empty());
        fs::remove_file(session).unwrap();
        fs::remove_file(path.join("startup")).unwrap();
        fs::remove_dir(path).unwrap();
    }
}
