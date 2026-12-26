//! Profile-owned stores are selected as one unit. Work already in flight can
//! finish with its original store even after the browser window changes profile.
use super::{
    BrowserStore, blocker::Blocker, browsing_time::BrowsingTime, downloads, media::Icons,
    notes::Notes, profiles::WebStorage, recent::Recent,
};
use std::{
    fs,
    path::PathBuf,
    sync::{Arc, RwLock},
};
use tauri::{AppHandle, Manager};

pub struct Scope {
    pub popups: Arc<super::popups::Sites>,
    pub data: PathBuf,
    pub web: Option<WebStorage>,
    pub browser: Arc<BrowserStore>,
    pub blocker: Arc<Blocker>,
    pub time: Arc<BrowsingTime>,
    pub downloads: Arc<downloads::Store>,
    pub icons: Arc<Icons>,
    pub notes: Arc<Notes>,
    pub recent: Arc<Recent>,
    pub hidden: Arc<super::hidden::Hidden>,
    pub styles: Arc<super::site_styles::Store>,
}

impl Scope {
    pub fn open(
        data: PathBuf,
        browser: BrowserStore,
        web: Option<WebStorage>,
    ) -> Result<Self, String> {
        fs::create_dir_all(&data).map_err(|error| error.to_string())?;
        Ok(Self {
            popups: Arc::new(super::popups::Sites::open(&data)),
            browser: Arc::new(browser),
            blocker: Arc::new(Blocker::open(data.join("blocker.json"))),
            time: Arc::new(BrowsingTime::open(data.join("browsing-time.json"))),
            downloads: Arc::new(downloads::init(&data)?),
            icons: Arc::new(Icons::open(data.join("icons.json"))),
            notes: Arc::new(Notes(std::sync::Mutex::new(data.join("Notes")))),
            recent: Arc::new(Recent::open(data.join("recent.json"))),
            hidden: Arc::new(super::hidden::Hidden::open(
                data.join("hidden-elements.json"),
            )),
            styles: Arc::new(super::site_styles::Store::open(
                data.join("site-styles.json"),
            )),
            data,
            web,
        })
    }
}

pub struct Runtime(RwLock<Arc<Scope>>);

impl Runtime {
    pub fn new(scope: Scope) -> Self {
        Self(RwLock::new(Arc::new(scope)))
    }

    pub fn current(&self) -> Arc<Scope> {
        self.0.read().expect("profile scope").clone()
    }

    pub fn swap(&self, scope: Arc<Scope>) {
        *self.0.write().expect("profile scope") = scope;
    }
}

pub fn scope(app: &AppHandle) -> Arc<Scope> {
    app.state::<Runtime>().current()
}

pub fn try_scope(app: &AppHandle) -> Option<Arc<Scope>> {
    Some(app.try_state::<Runtime>()?.current())
}
