//! WebView2 already downloads the document icon and knows which tab is audible.
use super::{ShellEmitter, layout::tab_label, state};
use std::{
    collections::{BTreeMap, HashMap, HashSet, VecDeque},
    path::PathBuf,
    sync::{Arc, Mutex, OnceLock, mpsc},
};
use tauri::{AppHandle, Manager};

const LIMIT: usize = 512;
const MAX_CACHE: usize = 4 * 1024 * 1024;
#[derive(Default)]
struct Cache(VecDeque<(String, String)>);

impl Cache {
    fn insert(&mut self, key: String, data: String) -> bool {
        self.insert_preserving(key, data, HashSet::new)
    }

    fn insert_preserving(
        &mut self,
        key: String,
        data: String,
        open: impl FnOnce() -> HashSet<String>,
    ) -> bool {
        if self.0.iter().any(|(k, v)| k == &key && v == &data) {
            return false;
        }
        self.0.retain(|(k, _)| k != &key);
        self.0.push_back((key, data));
        let mut bytes = 1 + self
            .0
            .iter()
            .map(|(k, v)| k.len() + v.len() + 8)
            .sum::<usize>();
        if self.0.len() > LIMIT || bytes > MAX_CACHE {
            let protected = open();
            while self.0.len() > LIMIT || bytes > MAX_CACHE {
                let index = self
                    .0
                    .iter()
                    .take(self.0.len() - 1)
                    .position(|(k, _)| !protected.contains(k))
                    .unwrap_or(0);
                let (k, v) = self.0.remove(index).unwrap();
                bytes -= k.len() + v.len() + 8;
            }
        }
        true
    }
}

// The existing writer also warms the cache while WebView2 starts. Live icons
// can arrive before the disk read finishes, and a clear must win over that read.
#[derive(Default)]
struct Regular {
    cache: Mutex<Cache>,
    ready: OnceLock<()>,
}

impl Regular {
    fn finish(&self, mut saved: Cache) {
        if let Ok(mut current) = self.cache.lock() {
            if self.ready.get().is_some() {
                return;
            }
            for (key, value) in current.0.drain(..) {
                saved.insert(key, value);
            }
            *current = saved;
        }
        let _ = self.ready.set(());
    }
}

// Every newly opened store has a distinct identity, including A -> B -> A.
pub struct Icons {
    pub(super) scope: u32,
    regular: Arc<Regular>,
    private: Mutex<Cache>,
    path: PathBuf,
    writer: OnceLock<mpsc::SyncSender<()>>,
}

impl Icons {
    fn load(path: &std::path::Path) -> Cache {
        let mut cache = Cache::default();
        if let Ok(text) = std::fs::read_to_string(path)
            && text.len() <= MAX_CACHE
            && let Ok(rows) = serde_json::from_str::<Vec<(String, String)>>(&text)
        {
            // Each row in the file already accounts for its JSON delimiters.
            // Keep the newest value per origin without rescanning every prefix.
            let mut seen = HashSet::new();
            for (k, v) in rows.into_iter().take(LIMIT).rev() {
                if v.starts_with("data:image/png;base64,")
                    && v.len() < 88000
                    && seen.insert(k.clone())
                {
                    cache.0.push_front((k, v));
                }
            }
        }
        cache
    }

    pub fn open(path: PathBuf) -> Self {
        use std::sync::atomic::{AtomicU32, Ordering};
        static NEXT_SCOPE: AtomicU32 = AtomicU32::new(1);
        let store = Self {
            scope: NEXT_SCOPE.fetch_add(1, Ordering::Relaxed),
            regular: Arc::default(),
            private: Mutex::default(),
            path,
            writer: OnceLock::new(),
        };
        // A new profile has nothing to hydrate. Don't keep an idle thread
        // until a regular page actually supplies an icon.
        if matches!(store.path.try_exists(), Ok(false)) {
            let _ = store.regular.ready.set(());
        } else {
            store.writer.get_or_init(|| store.start_writer(true));
        }
        store
    }

    fn save(&self) {
        let writer = self.writer.get_or_init(|| self.start_writer(false));
        let _ = writer.try_send(());
    }

    fn start_writer(&self, hydrate: bool) -> mpsc::SyncSender<()> {
        let (save, rx) = mpsc::sync_channel(1);
        let path = self.path.clone();
        let disk = self.regular.clone();
        // Only regular browsing reaches this writer. Coalesce bursts during restore.
        std::thread::spawn(move || {
            if hydrate {
                disk.finish(Self::load(&path));
            }
            while rx.recv().is_ok() {
                let Ok(cache) = disk.cache.lock() else { break };
                let Ok(bytes) = serde_json::to_vec(&cache.0) else {
                    continue;
                };
                drop(cache);
                let tmp = path.with_extension("json.tmp");
                if let Err(e) =
                    std::fs::write(&tmp, bytes).and_then(|_| std::fs::rename(&tmp, &path))
                {
                    eprintln!("Saving site icons: {e}");
                }
            }
        });
        save
    }
    fn cache(&self, private: bool) -> &Mutex<Cache> {
        if private {
            &self.private
        } else {
            &self.regular.cache
        }
    }
}
#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IconRequest {
    scope: u32,
    private: bool,
    space: u32,
    sidebar: bool,
    origins: HashSet<String>,
    hosts: HashSet<String>,
    known: HashSet<String>,
}

pub fn icons(app: &AppHandle, request: IconRequest) -> Result<BTreeMap<String, String>, String> {
    let scope = super::runtime_profile::scope(app);
    let store = &scope.icons;
    if request.scope != store.scope {
        return Ok(BTreeMap::new());
    }
    let tabs = state::tabs(app)?;
    let active = state::active_id(app);
    if !tabs.iter().any(|tab| {
        Some(tab.id) == active && tab.space == request.space && tab.private == request.private
    }) {
        return Ok(BTreeMap::new());
    }
    let mut keys = request.origins;
    if request.sidebar {
        keys.extend(sidebar_origins(&tabs, request.space, request.private));
    }
    if keys.is_empty() && request.hosts.is_empty() {
        return Ok(BTreeMap::new());
    }
    if !request.private {
        store.regular.ready.wait();
    }
    let cache = store
        .cache(request.private)
        .lock()
        .map_err(|e| e.to_string())?;
    Ok(cache
        .0
        .iter()
        .filter(|(key, _)| {
            !request.known.contains(key)
                && (keys.contains(key)
                    || (!request.hosts.is_empty()
                        && tauri::Url::parse(key).ok().is_some_and(|url| {
                            url.host_str().is_some_and(|host| {
                                request.hosts.contains(host.trim_end_matches('.'))
                            })
                        })))
        })
        .take(LIMIT)
        .cloned()
        .collect())
}

fn origins<'a>(tabs: impl Iterator<Item = &'a state::TabState>) -> HashSet<String> {
    tabs.filter_map(|tab| tauri::Url::parse(&tab.url).ok())
        .filter(|url| matches!(url.scheme(), "http" | "https"))
        .map(|url| url.origin().ascii_serialization())
        .collect()
}

// Match the three preview slots in the Spaces menu, including blank tabs.
fn sidebar_origins(tabs: &[state::TabState], space: u32, private: bool) -> HashSet<String> {
    let mut counts = HashMap::<u32, usize>::new();
    origins(tabs.iter().filter(|tab| {
        if tab.private != private {
            return false;
        }
        if tab.space == space {
            return true;
        }
        let seen = counts.entry(tab.space).or_default();
        *seen += 1;
        *seen <= 3
    }))
}

#[test]
fn sidebar_covers_current_space_and_previews_only() {
    let mut tabs = Vec::new();
    for id in 1..=6 {
        let mut tab = state::TabState::new(id);
        tab.space = if id <= 4 { 1 } else { 0 };
        tab.url = format!("https://site{id}.test/");
        tab.private = id == 6;
        tabs.push(tab);
    }
    let keys = sidebar_origins(&tabs, 0, false);
    assert_eq!(keys.len(), 4);
    assert!(keys.contains("https://site5.test"));
    assert!(!keys.contains("https://site4.test"));
    assert!(!keys.contains("https://site6.test"));
    assert!(sidebar_origins(&tabs, 1, false).contains("https://site4.test"));
}

pub(super) fn sidebar_icons(
    app: &AppHandle,
    state: &state::BrowserState,
) -> BTreeMap<String, String> {
    let Some(active) = state.tabs.iter().find(|tab| tab.id == state.active_id) else {
        return BTreeMap::new();
    };
    let keys = sidebar_origins(&state.tabs, active.space, active.private);
    let scope = super::runtime_profile::scope(app);
    if scope.icons.scope != state.icon_scope {
        return BTreeMap::new();
    }
    if !active.private && !keys.is_empty() {
        scope.icons.regular.ready.wait();
    }
    let Ok(cache) = scope.icons.cache(active.private).lock() else {
        return BTreeMap::new();
    };
    cache
        .0
        .iter()
        .filter(|(key, _)| keys.contains(key))
        .cloned()
        .collect()
}

fn clear(app: &AppHandle, private: bool) {
    let store = super::runtime_profile::scope(app).icons.clone();
    if let Ok(mut cache) = store.cache(private).lock() {
        cache.0.clear();
        if !private {
            let _ = store.regular.ready.set(());
        }
    }
    if !private {
        store.save();
    }
    let _ = app.emit_shell("page-icon", ("", "", private, store.scope));
}
pub fn forget_private(app: &AppHandle) {
    clear(app, true)
}
pub fn forget_regular(app: &AppHandle) {
    clear(app, false)
}

#[cfg(windows)]
fn icon(app: &AppHandle, id: u32, url: &str, png: &[u8], fallback: bool) {
    use base64::{Engine, engine::general_purpose::STANDARD};
    if !png.starts_with(b"\x89PNG\r\n\x1a\n") || png.len() > 65536 {
        return;
    }
    let Ok(page) = tauri::Url::parse(url) else {
        return;
    };
    if !matches!(page.scheme(), "http" | "https") {
        return;
    }
    let origin = page.origin().ascii_serialization();
    let data = format!("data:image/png;base64,{}", STANDARD.encode(png));
    let store = super::runtime_profile::scope(app).icons.clone();
    let Some(private) = state::page_privacy(app, id, url) else {
        return;
    };
    let Ok(mut cache) = store.cache(private).lock() else {
        return;
    };
    if fallback && cache.0.iter().any(|(k, _)| k == &origin) {
        return;
    }
    if !cache.insert_preserving(origin.clone(), data.clone(), || {
        origins(state::tabs(app).unwrap_or_default().iter())
    }) {
        return;
    }
    drop(cache);
    if !private {
        store.save();
    }
    let _ = app.emit_shell("page-icon", (origin, data, private, store.scope));
}

#[cfg(windows)]
fn discover(app: AppHandle, id: u32, url: String) {
    use base64::{Engine, engine::general_purpose::STANDARD};
    use webview2_com::CallDevToolsProtocolMethodCompletedHandler;
    use windows::core::{HSTRING, w};
    let Ok(page) = tauri::Url::parse(&url) else {
        return;
    };
    if !matches!(page.scheme(), "http" | "https") {
        return;
    }
    let origin = page.origin().ascii_serialization();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_millis(800)).await;
        let Some(view) = app.get_webview(&tab_label(id)) else {
            return;
        };
        if super::runtime_profile::scope(&app)
            .icons
            .clone()
            .cache(state::private(&app, id))
            .lock()
            .is_ok_and(|c| c.0.iter().any(|(k, _)| k == &origin))
        {
            return;
        }
        let params=serde_json::json!({"expression":include_str!("discover_icon.js"),"awaitPromise":true,"returnByValue":true}).to_string();
        let _ = view.with_webview(move |v| unsafe {
            let Ok(core) = v.controller().CoreWebView2() else {
                return;
            };
            let _ = core.CallDevToolsProtocolMethod(
                w!("Runtime.evaluate"),
                &HSTRING::from(params),
                &CallDevToolsProtocolMethodCompletedHandler::create(Box::new(
                    move |status, data| {
                        if status.is_err() || data.len() > 90000 {
                            return Ok(());
                        }
                        if let Ok(json) = serde_json::from_str::<serde_json::Value>(&data) {
                            if let Some(encoded) = json["result"]["value"]
                                .as_str()
                                .and_then(|s| s.strip_prefix("data:image/png;base64,"))
                            {
                                if let Ok(bytes) = STANDARD.decode(encoded) {
                                    icon(&app, id, &url, &bytes, true);
                                }
                            }
                        }
                        Ok(())
                    },
                )),
            );
        });
    });
}

#[test]
fn live_icons_and_clears_take_priority_over_a_pending_read() {
    let regular = Regular::default();
    regular
        .cache
        .lock()
        .unwrap()
        .insert("site".into(), "live".into());
    let mut disk = Cache::default();
    disk.insert("site".into(), "old".into());
    disk.insert("other".into(), "cached".into());
    regular.finish(disk);
    let cache = regular.cache.lock().unwrap();
    assert_eq!(cache.0.len(), 2);
    assert_eq!(cache.0.back().unwrap().1, "live");
    let cleared = Regular::default();
    cleared.ready.set(()).unwrap();
    let mut disk = Cache::default();
    disk.insert("site".into(), "old".into());
    cleared.finish(disk);
    assert!(cleared.cache.lock().unwrap().0.is_empty());
}

#[test]
fn empty_icon_store_is_ready_without_a_writer_until_first_save() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("icons.json");
    let store = Icons::open(path.clone());
    assert!(store.regular.ready.get().is_some());
    assert!(store.writer.get().is_none());
    let mut cache = store.regular.cache.lock().unwrap();
    cache.insert("site".into(), "data:image/png;base64,AAA=".into());
    drop(cache);
    store.save();
    assert!(store.writer.get().is_some());
    for _ in 0..100 {
        if path.is_file() {
            break;
        }
        std::thread::sleep(std::time::Duration::from_millis(10));
    }
    assert_eq!(Icons::load(&path).0.len(), 1);
}

#[test]
fn saved_icons_are_filtered_and_deduplicated() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("icons.json");
    std::fs::write(
        &path,
        r#"[["a","data:image/png;base64,AAA="],["b","bad"],["a","data:image/png;base64,BBB="]]"#,
    )
    .unwrap();
    let cache = Icons::load(&path);
    assert_eq!(cache.0.len(), 1);
    assert_eq!(cache.0[0].1, "data:image/png;base64,BBB=");
}

#[test]
fn icon_capacity_and_replacement() {
    let mut c = Cache::default();
    for i in 0..=LIMIT {
        assert!(c.insert(i.to_string(), "a".into()));
    }
    assert_eq!(c.0.len(), LIMIT);
    assert_eq!(c.0.front().unwrap().0, "1");
    assert!(c.insert_preserving("new".into(), "a".into(), || HashSet::from(["1".into()])));
    assert_eq!(c.0.front().unwrap().0, "1");
    assert!(!c.0.iter().any(|(key, _)| key == "2"));
    assert!(!c.insert("3".into(), "a".into()));
    assert!(c.insert("3".into(), "b".into()));
    assert_eq!(c.0.len(), LIMIT);
}

pub fn mute(app: &AppHandle, ids: Vec<u32>, muted: bool) -> Result<(), String> {
    let tabs = state::tabs(app)?;
    for tab in tabs.into_iter().filter(|t| ids.contains(&t.id)) {
        #[cfg(windows)]
        if let Some(view) = app.get_webview(&tab_label(tab.id)) {
            let owner = app.clone();
            view.with_webview(move |v| unsafe {
                use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2_8;
                use windows::core::Interface;
                if let Ok(audio) = v
                    .controller()
                    .CoreWebView2()
                    .and_then(|c| c.cast::<ICoreWebView2_8>())
                {
                    let mut actual = windows::core::BOOL::default();
                    let _ = audio.SetIsMuted(muted);
                    if audio.IsMuted(&mut actual).is_ok() {
                        state::audio(&owner, tab.id, None, Some(actual.as_bool()));
                    }
                }
            })
            .map_err(|e| e.to_string())?;
            continue;
        }
        state::audio(app, tab.id, None, Some(muted));
    }
    Ok(())
}

#[cfg(windows)]
pub fn observe(app: &AppHandle, id: u32, view: &tauri::Webview) {
    use webview2_com::{
        FaviconChangedEventHandler, GetFaviconCompletedHandler,
        IsDocumentPlayingAudioChangedEventHandler, IsMutedChangedEventHandler,
        Microsoft::Web::WebView2::Win32::*,
    };
    use windows::core::{BOOL, Interface};
    let owner = app.clone();
    let muted = state::tabs(app).is_ok_and(|tabs| tabs.iter().any(|t| t.id == id && t.muted));
    let _ = view.with_webview(move |v| unsafe {
        let Ok(core) = v.controller().CoreWebView2() else {
            return;
        };
        super::notifications::observe(&owner, id, &core);
        let mut token = 0;
        if let Ok(audio) = core.cast::<ICoreWebView2_8>() {
            if muted {
                let _ = audio.SetIsMuted(true);
            }
            let app = owner.clone();
            let _ = audio.add_IsDocumentPlayingAudioChanged(
                &IsDocumentPlayingAudioChangedEventHandler::create(Box::new(move |sender, _| {
                    if let Some(source) = sender {
                        let mut playing = BOOL::default();
                        source
                            .cast::<ICoreWebView2_8>()?
                            .IsDocumentPlayingAudio(&mut playing)?;
                        if !update_playback(&app, id, playing.as_bool()) {
                            state::audio(&app, id, Some(playing.as_bool()), None);
                        }
                    }
                    Ok(())
                })),
                &mut token,
            );
            let app = owner.clone();
            let _ = audio.add_IsMutedChanged(
                &IsMutedChangedEventHandler::create(Box::new(move |sender, _| {
                    if let Some(source) = sender {
                        let mut muted = BOOL::default();
                        source.cast::<ICoreWebView2_8>()?.IsMuted(&mut muted)?;
                        state::audio(&app, id, None, Some(muted.as_bool()));
                    }
                    Ok(())
                })),
                &mut token,
            );
        }
        let fallback = owner.clone();
        let _ = core.add_NavigationCompleted(
            &webview2_com::NavigationCompletedEventHandler::create(Box::new(move |sender, _| {
                if let Some(source) = sender {
                    let mut uri = windows::core::PWSTR::null();
                    source.Source(&mut uri)?;
                    discover(fallback.clone(), id, webview2_com::take_pwstr(uri));
                }
                Ok(())
            })),
            &mut token,
        );
        if let Ok(icons) = core.cast::<ICoreWebView2_15>() {
            let _ = icons.add_FaviconChanged(
                &FaviconChangedEventHandler::create(Box::new(move |sender, _| {
                    let Some(source) = sender else { return Ok(()) };
                    let app = owner.clone();
                    let mut uri = windows::core::PWSTR::null();
                    source.Source(&mut uri)?;
                    let url = webview2_com::take_pwstr(uri);
                    source.cast::<ICoreWebView2_15>()?.GetFavicon(
                        COREWEBVIEW2_FAVICON_IMAGE_FORMAT_PNG,
                        &GetFaviconCompletedHandler::create(Box::new(move |status, stream| {
                            if let Some(stream) = status.ok().and(stream) {
                                let mut bytes = vec![0u8; 65537];
                                let mut n = 0;
                                if stream
                                    .Read(bytes.as_mut_ptr().cast(), 65537, Some(&mut n))
                                    .is_ok()
                                {
                                    icon(&app, id, &url, &bytes[..n as usize], false);
                                }
                            }
                            Ok(())
                        })),
                    )?;
                    Ok(())
                })),
                &mut token,
            );
        }
    });
}

#[derive(Default)]
pub struct BackgroundPlayer(std::sync::Mutex<Option<Playing>>);

#[derive(Clone, serde::Serialize)]
pub struct Playing {
    pub id: u32,
    title: String,
    paused: bool,
    #[serde(skip)]
    owner: String,
}

pub fn playing(app: &AppHandle) -> Option<Playing> {
    app.try_state::<BackgroundPlayer>()?.0.lock().ok()?.clone()
}
pub(super) fn retained(app: &AppHandle, id: u32) -> bool {
    app.try_state::<BackgroundPlayer>().is_some_and(|p| {
        p.0.lock()
            .is_ok_and(|v| v.as_ref().is_some_and(|t| t.id == id))
    })
}
#[cfg(windows)]
fn update_playback(app: &AppHandle, id: u32, audible: bool) -> bool {
    let player = app.state::<BackgroundPlayer>();
    let Ok(mut guard) = player.0.lock() else {
        return false;
    };
    let Some(tab) = guard.as_mut().filter(|t| t.id == id) else {
        return false;
    };
    tab.paused = !audible;
    let value = tab.clone();
    drop(guard);
    let _ = app.emit_shell("shared-playback", value);
    true
}
pub fn stop_playing(app: &AppHandle, id: u32) -> Result<(), String> {
    if retained(app, id) {
        if let Some(view) = app.get_webview(&super::layout::tab_label(id)) {
            view.close().map_err(|e| e.to_string())?;
        }
        let player = app.state::<BackgroundPlayer>();
        let mut guard = player.0.lock().map_err(|e| e.to_string())?;
        if guard.as_ref().is_some_and(|p| p.id == id) {
            *guard = None
        }
    }
    Ok(())
}
pub(super) fn release_owner(app: &AppHandle, owner: &str) -> Result<(), String> {
    if let Some(old) = playing(app).filter(|p| p.owner == owner) {
        stop_playing(app, old.id)?
    }
    Ok(())
}

// Keep at most one hidden player. Its original WebView2 profile owns all its site data.
pub(super) fn retain_audio(app: &AppHandle, owner: String, target: &str) -> Result<(), String> {
    release_owner(app, target)?;
    if !super::webviews::share_playing(app) {
        return Ok(());
    }
    let state = super::snapshot(app)?;
    let Some(tab) = state
        .tabs
        .iter()
        .filter(|t| {
            !t.private
                && t.audible
                && !t.muted
                && (t.url.starts_with("https://") || t.url.starts_with("http://"))
        })
        .max_by_key(|t| t.id == state.active_id)
    else {
        return Ok(());
    };
    let Some(view) = app.get_webview(&super::layout::tab_label(tab.id)) else {
        return Ok(());
    };
    if let Some(old) = playing(app) {
        stop_playing(app, old.id)?
    }
    view.hide().map_err(|e| e.to_string())?;
    *app.state::<BackgroundPlayer>()
        .0
        .lock()
        .map_err(|e| e.to_string())? = Some(Playing {
        id: tab.id,
        owner,
        title: tab.title.chars().take(160).collect(),
        paused: false,
    });
    Ok(())
}
