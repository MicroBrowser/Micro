use std::sync::Mutex;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};

#[derive(Default)]
pub struct ActiveTab(pub Mutex<Option<u32>>);

pub fn set_active(app: &tauri::AppHandle, id: Option<u32>) {
    if let Ok(mut guard) = app.state::<ActiveTab>().0.lock() {
        *guard = id;
    }
}

#[derive(Clone, Serialize)]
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
}

#[derive(Default)]
struct BrowserInner {
    next_id: u32,
    tabs: Vec<TabState>,
    active_id: u32,
}

impl BrowserInner {
    fn active_id(&self) -> u32 {
        self.active_id
    }

    fn snapshot(&self) -> BrowserState {
        BrowserState {
            tabs: self.tabs.clone(),
            active_id: self.active_id,
        }
    }

    fn add_tab(&mut self, title: String, url: String) -> u32 {
        let id = self.next_id;
        self.next_id += 1;
        self.tabs.push(TabState { id, title, url });
        self.active_id = id;
        id
    }

    fn close_tab(&mut self, id: u32) {
        let Some(index) = self.tabs.iter().position(|tab| tab.id == id) else {
            return;
        };

        let was_active = self.active_id == id;
        self.tabs.remove(index);

        if self.tabs.is_empty() {
            let id = self.next_id;
            self.next_id += 1;
            self.tabs.push(TabState::new(id));
            self.active_id = id;
        } else if was_active {
            let next_index = index.min(self.tabs.len() - 1);
            self.active_id = self.tabs[next_index].id;
        }
    }

    fn activate_tab(&mut self, id: u32) {
        if self.tabs.iter().any(|tab| tab.id == id) {
            self.active_id = id;
        }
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

pub struct BrowserStore(Mutex<BrowserInner>);

impl Default for BrowserStore {
    fn default() -> Self {
        Self(Mutex::new(BrowserInner {
            next_id: 2,
            tabs: vec![TabState::new(1)],
            active_id: 1,
        }))
    }
}

fn with_browser_store<R>(
    app: &AppHandle,
    action: impl FnOnce(&mut BrowserInner) -> R,
) -> Result<R, String> {
    let state = app.state::<BrowserStore>();
    let mut store = state.0.lock().map_err(|error| error.to_string())?;
    Ok(action(&mut store))
}

pub fn browser_snapshot(app: &AppHandle) -> Result<BrowserState, String> {
    with_browser_store(app, |store| store.snapshot())
}

pub fn browser_emit(app: &AppHandle, state: &BrowserState) {
    let _ = app.emit("browser-state", state);
}

pub fn browser_emit_snapshot(app: &AppHandle) {
    if let Ok(state) = browser_snapshot(app) {
        browser_emit(app, &state);
    }
}

pub fn browser_active_id(app: &AppHandle) -> Option<u32> {
    with_browser_store(app, |store| store.active_id()).ok()
}

pub fn browser_add_tab(app: &AppHandle, title: String, url: String) -> Result<u32, String> {
    with_browser_store(app, |store| store.add_tab(title, url))
}

pub fn browser_close_tab(app: &AppHandle, id: u32) -> Result<(), String> {
    with_browser_store(app, |store| store.close_tab(id))
}

pub fn browser_activate_tab(app: &AppHandle, id: u32) -> Result<(), String> {
    with_browser_store(app, |store| store.activate_tab(id))
}

pub fn browser_reorder_tab(app: &AppHandle, source_id: u32, target_id: u32) -> Result<(), String> {
    with_browser_store(app, |store| store.reorder_tab(source_id, target_id))
}

pub fn browser_set_url(app: &AppHandle, id: u32, url: String, title: String) -> Result<(), String> {
    with_browser_store(app, |store| store.set_url(id, url, title))
}

pub fn browser_set_title(app: &AppHandle, id: u32, title: String) -> Result<(), String> {
    with_browser_store(app, |store| store.set_title(id, title))
}
