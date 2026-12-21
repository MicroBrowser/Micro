//! WebView2 already downloads the document icon and knows which tab is audible.
use super::{layout::tab_label, state};
use std::{
    collections::{BTreeMap, VecDeque},
    path::PathBuf,
    sync::{Arc, Mutex, mpsc},
};
use tauri::{AppHandle, Emitter, Manager};

const LIMIT: usize = 512;
const MAX_CACHE: usize = 4 * 1024 * 1024;
#[derive(Default)]
struct Cache(VecDeque<(String, String)>);

impl Cache {
    fn insert(&mut self, key: String, data: String) -> bool {
        if self.0.iter().any(|(k, v)| k == &key && v == &data) {
            return false;
        }
        self.0.retain(|(k, _)| k != &key);
        self.0.push_back((key, data));
        while self.0.len() > LIMIT
            || self
                .0
                .iter()
                .map(|(k, v)| k.len() + v.len() + 8)
                .sum::<usize>()
                > MAX_CACHE
        {
            self.0.pop_front();
        }
        true
    }
}
pub struct Icons {
    regular: Arc<Mutex<Cache>>,
    private: Mutex<Cache>,
    save: mpsc::SyncSender<()>,
}

impl Icons {
    pub fn open(path: PathBuf) -> Self {
        let mut cache = Cache::default();
        if let Ok(bytes) = std::fs::read(&path) {
            if bytes.len() <= MAX_CACHE {
                if let Ok(rows) = serde_json::from_slice::<Vec<(String, String)>>(&bytes) {
                    for (k, v) in rows.into_iter().take(LIMIT) {
                        if v.starts_with("data:image/png;base64,") && v.len() < 88000 {
                            cache.insert(k, v);
                        }
                    }
                }
            }
        }
        let regular = Arc::new(Mutex::new(cache));
        let (save, rx) = mpsc::sync_channel(1);
        let disk = regular.clone();
        // Only regular browsing reaches this writer. Coalesce bursts during restore.
        std::thread::spawn(move || {
            while rx.recv().is_ok() {
                let Ok(cache) = disk.lock() else { break };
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
        Self {
            regular,
            private: Mutex::default(),
            save,
        }
    }
    fn cache(&self, private: bool) -> &Mutex<Cache> {
        if private {
            &self.private
        } else {
            &self.regular
        }
    }
}
pub fn icons(app: &AppHandle) -> Result<BTreeMap<String, String>, String> {
    let private = state::active_id(app).is_some_and(|id| state::private(app, id));
    let store = super::runtime_profile::scope(app).icons.clone();
    let cache = store.cache(private).lock().map_err(|e| e.to_string())?;
    Ok(cache.0.iter().cloned().collect())
}

fn clear(app: &AppHandle, private: bool) {
    let store = super::runtime_profile::scope(app).icons.clone();
    if let Ok(mut cache) = store.cache(private).lock() {
        cache.0.clear();
    }
    if !private {
        let _ = store.save.try_send(());
    }
    let _ = app.emit_to("main", "page-icon", ("", "", private));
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
    let private = state::private(app, id);
    let Ok(mut cache) = store.cache(private).lock() else {
        return;
    };
    if !state::tabs(app).is_ok_and(|tabs| {
        tabs.iter()
            .any(|t| t.id == id && t.url == url && t.private == private)
    }) {
        return;
    }
    if fallback && cache.0.iter().any(|(k, _)| k == &origin) {
        return;
    }
    if !cache.insert(origin.clone(), data.clone()) {
        return;
    }
    drop(cache);
    if !private {
        let _ = store.save.try_send(());
    }
    let _ = app.emit_to("main", "page-icon", (origin, data, private));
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
fn icon_capacity_and_replacement() {
    let mut c = Cache::default();
    for i in 0..=LIMIT {
        assert!(c.insert(i.to_string(), "a".into()));
    }
    assert_eq!(c.0.len(), LIMIT);
    assert_eq!(c.0.front().unwrap().0, "1");
    assert!(!c.insert("2".into(), "a".into()));
    assert!(c.insert("2".into(), "b".into()));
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
        super::notifications::observe(&owner, &core);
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
                        state::audio(&app, id, Some(playing.as_bool()), None);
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
