use std::{fs, path::PathBuf, sync::Mutex};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};

#[derive(Clone, Serialize, Deserialize)]
pub struct TabState {
    pub id: u32,
    pub title: String,
    pub url: String,
}

impl TabState {
    pub fn new(id: u32) -> Self {
        Self {
            id,
            title: "New Tab".to_string(),
            url: String::new(),
        }
    }
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BrowserState {
    pub tabs: Vec<TabState>,
    pub active_id: u32,
    pub sleeping: Vec<u32>,
    pub split: Option<SplitView>,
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

#[derive(Clone, Copy, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub enum SplitOrientation {
    #[default]
    SideBySide,
    Stacked,
}

#[derive(Serialize, Deserialize)]
struct BrowserInner {
    next_id: u32,
    tabs: Vec<TabState>,
    active_id: u32,
    #[serde(default)]
    split: Option<SplitView>,
}

impl BrowserInner {
    fn initial() -> Self {
        Self {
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
        BrowserState {
            tabs: self.tabs.clone(),
            active_id: self.active_id,
            sleeping: Vec::new(),
            split: self.split.clone(),
        }
    }

    fn add_tab(&mut self, title: String, url: String) -> u32 {
        let id = self.next_id;
        self.next_id += 1;
        self.tabs.push(TabState { id, title, url });
        self.active_id = id;
        self.split = None;
        id
    }

    fn close_tab(&mut self, id: u32) {
        let Some(index) = self.tabs.iter().position(|tab| tab.id == id) else {
            return;
        };
        let was_active = self.active_id == id;
        if self
            .split
            .as_ref()
            .is_some_and(|split| split.first_id == id || split.second_id == id)
        {
            self.split = None;
        }
        self.tabs.remove(index);
        if self.tabs.is_empty() {
            let id = self.next_id;
            self.next_id += 1;
            self.tabs.push(TabState::new(id));
            self.active_id = id;
        } else if was_active {
            self.active_id = self.tabs[index.min(self.tabs.len() - 1)].id;
        }
    }

    fn activate_tab(&mut self, id: u32) {
        if self.tabs.iter().any(|tab| tab.id == id) {
            if self
                .split
                .as_ref()
                .is_some_and(|split| split.first_id != id && split.second_id != id)
            {
                self.split = None;
            }
            self.active_id = id;
        }
    }

    fn split_tabs(&mut self, first_id: u32, second_id: u32) -> bool {
        if first_id == second_id
            || !self.tabs.iter().any(|tab| tab.id == first_id)
            || !self.tabs.iter().any(|tab| tab.id == second_id)
        {
            return false;
        }
        self.split = Some(SplitView {
            first_id,
            second_id,
            ratio: 0.5,
            orientation: SplitOrientation::SideBySide,
        });
        self.active_id = second_id;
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

    fn reorder_tab(&mut self, source_id: u32, target_id: u32) {
        let Some(source_index) = self.tabs.iter().position(|tab| tab.id == source_id) else {
            return;
        };
        let Some(target_index) = self.tabs.iter().position(|tab| tab.id == target_id) else {
            return;
        };
        let tab = self.tabs.remove(source_index);
        self.tabs.insert(target_index, tab);
    }

    fn set_url(&mut self, id: u32, url: String, title: String) {
        if let Some(tab) = self.tabs.iter_mut().find(|tab| tab.id == id) {
            tab.url = url;
            tab.title = title;
        }
    }

    fn set_title(&mut self, id: u32, title: String) {
        if let Some(tab) = self.tabs.iter_mut().find(|tab| tab.id == id) {
            tab.title = title;
        }
    }
}

pub struct BrowserStore {
    inner: Mutex<BrowserInner>,
    session_path: PathBuf,
}

impl BrowserStore {
    pub fn open(session_path: PathBuf) -> Result<Self, String> {
        let fresh = fs::read(session_path.with_file_name("startup")).is_ok_and(|v| v == b"new");
        let inner = if fresh {
            BrowserInner::initial()
        } else {
            match fs::read(&session_path) {
                Ok(bytes) => serde_json::from_slice::<BrowserInner>(&bytes)
                    .ok()
                    .filter(BrowserInner::is_valid)
                    .unwrap_or_else(BrowserInner::initial),
                Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
                    BrowserInner::initial()
                }
                Err(error) => return Err(format!("read browser session: {error}")),
            }
        };
        Ok(Self {
            inner: Mutex::new(inner),
            session_path,
        })
    }

    pub fn set_startup(&self, fresh: bool) -> Result<(), String> {
        fs::write(
            self.session_path.with_file_name("startup"),
            if fresh { "new" } else { "restore" },
        )
        .map_err(|e| e.to_string())
    }

    fn persist(&self, inner: &BrowserInner) -> Result<(), String> {
        let bytes = serde_json::to_vec(inner).map_err(|error| error.to_string())?;
        let temporary_path = self.session_path.with_extension("json.tmp");
        fs::write(&temporary_path, bytes)
            .map_err(|error| format!("write browser session: {error}"))?;
        fs::rename(&temporary_path, &self.session_path)
            .map_err(|error| format!("replace browser session: {error}"))
    }
}

fn with_browser_store<R>(
    app: &AppHandle,
    action: impl FnOnce(&mut BrowserInner) -> R,
) -> Result<R, String> {
    let state = app.state::<BrowserStore>();
    let mut store = state.inner.lock().map_err(|error| error.to_string())?;
    let result = action(&mut store);
    if let Err(error) = state.persist(&store) {
        eprintln!("persist browser session: {error}");
    }
    Ok(result)
}

fn read_browser_store<R>(
    app: &AppHandle,
    action: impl FnOnce(&BrowserInner) -> R,
) -> Result<R, String> {
    let state = app.state::<BrowserStore>();
    let store = state.inner.lock().map_err(|error| error.to_string())?;
    Ok(action(&store))
}

pub fn snapshot(app: &AppHandle) -> Result<BrowserState, String> {
    let mut snapshot = read_browser_store(app, |store| store.snapshot())?;
    snapshot.sleeping = super::sleep::sleeping(app)?;
    Ok(snapshot)
}

pub fn emit(app: &AppHandle, state: &BrowserState) {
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

pub fn add_tab(app: &AppHandle, title: String, url: String) -> Result<u32, String> {
    with_browser_store(app, |store| store.add_tab(title, url))
}

pub fn split_tabs(app: &AppHandle, first_id: u32, second_id: u32) -> Result<bool, String> {
    with_browser_store(app, |store| store.split_tabs(first_id, second_id))
}

pub fn unsplit_tabs(app: &AppHandle) -> Result<(), String> {
    with_browser_store(app, |store| store.unsplit())
}

pub fn reverse_split(app: &AppHandle) -> Result<bool, String> {
    with_browser_store(app, |store| store.reverse_split())
}

pub fn set_split_orientation(
    app: &AppHandle,
    orientation: SplitOrientation,
) -> Result<bool, String> {
    with_browser_store(app, |store| store.set_split_orientation(orientation))
}

pub fn close_tab(app: &AppHandle, id: u32) -> Result<(), String> {
    with_browser_store(app, |store| store.close_tab(id))
}

pub fn activate_tab(app: &AppHandle, id: u32) -> Result<(), String> {
    with_browser_store(app, |store| store.activate_tab(id))
}

pub fn reorder_tab(app: &AppHandle, source_id: u32, target_id: u32) -> Result<(), String> {
    with_browser_store(app, |store| store.reorder_tab(source_id, target_id))
}

pub fn set_url(app: &AppHandle, id: u32, url: String, title: String) -> Result<(), String> {
    with_browser_store(app, |store| store.set_url(id, url, title))
}

pub fn set_title(app: &AppHandle, id: u32, title: String) -> Result<(), String> {
    with_browser_store(app, |store| store.set_title(id, title))
}

pub fn tabs(app: &AppHandle) -> Result<Vec<TabState>, String> {
    read_browser_store(app, |store| store.tabs.clone())
}
