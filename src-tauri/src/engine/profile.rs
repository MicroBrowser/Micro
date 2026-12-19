use std::{
    collections::{BTreeMap, BTreeSet},
    fs,
    sync::Mutex,
};
use tauri::{AppHandle, Manager};

#[derive(Default)]
pub struct Sites(Mutex<()>);

fn origins(app: &AppHandle) -> Result<BTreeSet<String>, String> {
    let path = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("storage-origins.json");
    match fs::read(path) {
        Ok(bytes) => serde_json::from_slice(&bytes).map_err(|e| e.to_string()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(BTreeSet::new()),
        Err(e) => Err(e.to_string()),
    }
}

fn update(app: &AppHandle, change: impl FnOnce(&mut BTreeSet<String>)) -> Result<(), String> {
    let state = app.state::<Sites>();
    let _guard = state.0.lock().map_err(|e| e.to_string())?;
    let mut sites = origins(app)?;
    let before = sites.len();
    change(&mut sites);
    if sites.len() != before {
        let path = app
            .path()
            .app_data_dir()
            .map_err(|e| e.to_string())?
            .join("storage-origins.json");
        fs::write(path, serde_json::to_vec(&sites).map_err(|e| e.to_string())?)
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn host(origin: &str) -> Option<String> {
    let url = tauri::Url::parse(origin).ok()?;
    if !matches!(url.scheme(), "http" | "https") || url.origin().ascii_serialization() != origin {
        return None;
    }
    let name = url.host_str()?;
    if matches!(name, "tauri.localhost" | "micro.internal") || origin == "http://localhost:1420" {
        return None;
    }
    Some(name.to_owned())
}

pub fn record(app: &AppHandle, id: u32) {
    if let Ok(tabs) = super::state::tabs(app) {
        if let Some(url) = tabs
            .iter()
            .find(|t| t.id == id)
            .and_then(|t| tauri::Url::parse(&t.url).ok())
        {
            let origin = url.origin().ascii_serialization();
            if host(&origin).is_some() {
                let _ = update(app, |sites| {
                    sites.insert(origin);
                });
            }
        }
    }
}

#[derive(serde::Serialize, Default)]
pub struct Site {
    cookies: usize,
    storage: bool,
}

fn domain(value: &str) -> String {
    value.trim_start_matches('.').to_ascii_lowercase()
}

pub fn list(app: &AppHandle) -> Result<BTreeMap<String, Site>, String> {
    let page = app.get_webview("main").ok_or("Missing browser")?;
    let mut result = BTreeMap::<String, Site>::new();
    for cookie in page.cookies().map_err(|e| e.to_string())? {
        if let Some(name) = cookie.domain() {
            result.entry(domain(name)).or_default().cookies += 1;
        }
    }
    for origin in origins(app)? {
        if let Some(name) = host(&origin) {
            result.entry(name).or_default().storage = true;
        }
    }
    Ok(result)
}

#[derive(serde::Deserialize)]
pub struct Clear {
    history: bool,
    cache: bool,
    cookies: bool,
    storage: bool,
    site: Option<String>,
}

pub fn clear(app: &AppHandle, options: Clear) -> Result<(), String> {
    let page = app.get_webview("main").ok_or("Missing browser")?;
    if options.site.is_some() && (options.history || options.cache) {
        return Err("History and cache are profile-wide.".into());
    }
    if options.history || options.cache {
        native(&page, None, options.history, options.cache)?;
    }
    if options.storage {
        for origin in origins(app)? {
            if let Some(name) = host(&origin) {
                if options.site.as_ref().is_some_and(|s| s != &name) {
                    continue;
                }
                native(&page, Some(origin.clone()), false, false)?;
                update(app, |sites| {
                    sites.remove(&origin);
                })?;
            }
        }
    }
    if options.cookies {
        for cookie in page.cookies().map_err(|e| e.to_string())? {
            if options
                .site
                .as_ref()
                .is_none_or(|s| cookie.domain().is_some_and(|d| domain(d) == *s))
            {
                page.delete_cookie(cookie).map_err(|e| e.to_string())?;
            }
        }
    }
    Ok(())
}

#[cfg(not(windows))]
fn native(_: &tauri::Webview, _: Option<String>, _: bool, _: bool) -> Result<(), String> {
    Err("Selective storage and history removal requires WebView2.".into())
}

// Run the COM calls on the UI thread, then wait for completion on the command worker.
#[cfg(windows)]
fn native(
    page: &tauri::Webview,
    origin: Option<String>,
    history: bool,
    cache: bool,
) -> Result<(), String> {
    use webview2_com::{
        CallDevToolsProtocolMethodCompletedHandler, ClearBrowsingDataCompletedHandler,
        Microsoft::Web::WebView2::Win32::*,
    };
    use windows::core::{HSTRING, Interface, w};
    let (tx, rx) = std::sync::mpsc::channel();
    page.with_webview(move |view| {
        let report=tx.clone();
        let start=||->windows::core::Result<()> {
            unsafe {
                let core=view.controller().CoreWebView2()?;
                if let Some(origin)=origin {
                    let params=serde_json::json!({"origin":origin,"storageTypes":"local_storage,indexeddb,websql,cache_storage,service_workers,file_systems"}).to_string();
                    core.CallDevToolsProtocolMethod(w!("Storage.clearDataForOrigin"), &HSTRING::from(params),
                        &CallDevToolsProtocolMethodCompletedHandler::create(Box::new(move |result,_|{
                            let _=tx.send(result.map_err(|e|e.to_string()));Ok(())
                        })))
                } else {
                    let mut kinds=0;
                    if history { kinds|=COREWEBVIEW2_BROWSING_DATA_KINDS_BROWSING_HISTORY.0; }
                    if cache { kinds|=COREWEBVIEW2_BROWSING_DATA_KINDS_DISK_CACHE.0; }
                    core.cast::<ICoreWebView2_13>()?.Profile()?.cast::<ICoreWebView2Profile2>()?
                    .ClearBrowsingData(COREWEBVIEW2_BROWSING_DATA_KINDS(kinds),&ClearBrowsingDataCompletedHandler::create(Box::new(move |result|{
                        let _=tx.send(result.map_err(|e|e.to_string()));Ok(())
                    })))
                }
            }
        };
        if let Err(err)=start(){let _=report.send(Err(err.to_string()));}
    }).map_err(|e|e.to_string())?;
    rx.recv_timeout(std::time::Duration::from_secs(15))
        .map_err(|e| e.to_string())?
}
