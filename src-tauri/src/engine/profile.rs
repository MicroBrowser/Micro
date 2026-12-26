use std::{
    collections::{BTreeMap, BTreeSet},
    fs,
    sync::Mutex,
};
use tauri::{AppHandle, Manager};

#[derive(Default)]
pub struct Sites(Mutex<()>);

fn origins(app: &AppHandle) -> Result<BTreeSet<String>, String> {
    let path = super::launch::directory(app)?.join("storage-origins.json");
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
        let path = super::launch::directory(app)?.join("storage-origins.json");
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
            .find(|t| !t.private && t.id == id)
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

// The persistent shell may belong to the profile that launched Micro. Use
// the active profile's runtime for storage operations, even on an empty tab.
fn with_profile_view<T>(
    app: &AppHandle,
    operation: impl FnOnce(&tauri::Webview) -> Result<T, String>,
) -> Result<T, String> {
    #[cfg(windows)]
    if let Some(profiles) = app.try_state::<super::profiles::Profiles>() {
        let _guard = profiles.operation.lock().map_err(|e| e.to_string())?;
        let storage = super::profiles::active_web(app)?;
        let window = app.get_window("main").ok_or("Missing browser window")?;
        let builder = tauri::webview::WebviewBuilder::new(
            format!("site-data-{}", uuid::Uuid::new_v4().simple()),
            tauri::WebviewUrl::External("about:blank".parse().unwrap()),
        )
        .data_directory(storage.directory)
        .scroll_bar_style(tauri::webview::ScrollBarStyle::FluentOverlay)
        .additional_browser_args(super::WEBVIEW_ARGS)
        .on_navigation(|url| url.as_str() == "about:blank");
        let builder = match storage.identifier {
            Some(id) => builder.profile_identifier(id),
            None => builder,
        };
        // Site controls dismiss on shell blur. A background cookie lookup
        // must never move focus away from the button or its open panel.
        let builder = builder.focused(false);
        let view = window
            .add_child(
                builder,
                tauri::PhysicalPosition::new(0, 0),
                tauri::PhysicalSize::new(0, 0),
            )
            .map_err(|e| e.to_string())?;
        let result = operation(&view);
        let closed = view.close().map_err(|e| e.to_string());
        return result.and_then(|value| closed.map(|()| value));
    }
    let page = app.get_webview("main").ok_or("Missing browser")?;
    operation(&page)
}

pub fn list(app: &AppHandle) -> Result<BTreeMap<String, Site>, String> {
    with_profile_view(app, |page| {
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
    })
}

#[derive(serde::Deserialize)]
pub struct Clear {
    history: bool,
    cache: bool,
    cookies: bool,
    storage: bool,
    site: Option<String>,
    sites: Option<BTreeSet<String>>,
}

pub fn clear(app: &AppHandle, options: Clear) -> Result<(), String> {
    with_profile_view(app, |page| {
        let selected = match (options.site, options.sites) {
            (None, None) => None,
            (Some(site), None) if !site.is_empty() => Some(BTreeSet::from([site])),
            (None, Some(sites)) if !sites.is_empty() && !sites.contains("") => Some(sites),
            _ => return Err("Select at least one site.".into()),
        };
        if selected.is_some() && (options.history || options.cache) {
            return Err("History and cache are profile-wide.".into());
        }
        if options.history || options.cache {
            native(page, None, options.history, options.cache)?;
            super::media::forget_regular(app);
        }
        if options.history {
            super::state::journey::clear(app)?;
            super::runtime_profile::scope(app).recent.clone().clear()?;
        }
        if options.storage {
            for origin in origins(app)? {
                if let Some(name) = host(&origin) {
                    if selected
                        .as_ref()
                        .is_some_and(|sites| !sites.contains(&name))
                    {
                        continue;
                    }
                    native(page, Some(origin.clone()), false, false)?;
                    update(app, |sites| {
                        sites.remove(&origin);
                    })?;
                }
            }
        }
        if options.cookies {
            let matches_site = |domain_name: Option<&str>| {
                selected
                    .as_ref()
                    .is_none_or(|s| domain_name.is_some_and(|d| s.contains(&domain(d))))
            };
            // WebView2 queues deletes. Keep the temporary controller alive
            // until removal is confirmed, including during a concurrent restore.
            for attempt in 0..=2 {
                let pending: Vec<_> = page
                    .cookies()
                    .map_err(|e| e.to_string())?
                    .into_iter()
                    .filter(|cookie| matches_site(cookie.domain()))
                    .collect();
                if pending.is_empty() {
                    break;
                }
                if attempt == 2 {
                    return Err("The site still has cookies. Close its tabs and try again.".into());
                }
                for cookie in pending {
                    page.delete_cookie(cookie).map_err(|e| e.to_string())?;
                }
                if !cfg!(windows) {
                    break;
                }
                if attempt == 1 {
                    // clear_profile runs on a blocking worker, never the UI thread.
                    std::thread::sleep(std::time::Duration::from_millis(25));
                }
            }
        }
        Ok(())
    })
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

#[derive(serde::Deserialize)]
pub struct PermissionChange {
    kind: String,
    value: String,
}

type Permissions = BTreeMap<String, String>;

pub fn permissions(
    app: &AppHandle,
    origin: String,
    change: Option<PermissionChange>,
) -> Result<Permissions, String> {
    let active = super::state::active_id(app).ok_or("No active tab")?;
    let page = app
        .get_webview(&super::layout::tab_label(active))
        .ok_or("Missing page")?;
    let url = page.url().map_err(|e| e.to_string())?;
    if host(&origin).is_none() || url.origin().ascii_serialization() != origin {
        return Err("Page changed. Reopen site controls.".into());
    }
    permission_settings(&page, origin, change)
}

#[cfg(not(windows))]
fn permission_settings(
    _: &tauri::Webview,
    _: String,
    _: Option<PermissionChange>,
) -> Result<Permissions, String> {
    Err("Permission controls require WebView2.".into())
}

#[cfg(windows)]
fn permission_settings(
    page: &tauri::Webview,
    origin: String,
    change: Option<PermissionChange>,
) -> Result<Permissions, String> {
    use webview2_com::{
        GetNonDefaultPermissionSettingsCompletedHandler, Microsoft::Web::WebView2::Win32::*,
        SetPermissionStateCompletedHandler, take_pwstr,
    };
    use windows::core::{HSTRING, Interface, PWSTR};
    const KINDS: [(&str, COREWEBVIEW2_PERMISSION_KIND); 4] = [
        ("Camera", COREWEBVIEW2_PERMISSION_KIND_CAMERA),
        ("Microphone", COREWEBVIEW2_PERMISSION_KIND_MICROPHONE),
        ("Location", COREWEBVIEW2_PERMISSION_KIND_GEOLOCATION),
        ("Notifications", COREWEBVIEW2_PERMISSION_KIND_NOTIFICATIONS),
    ];
    let change = change
        .map(|change| {
            let kind = KINDS
                .iter()
                .find(|(name, _)| *name == change.kind)
                .ok_or("Unknown permission")?
                .1;
            let state = match change.value.as_str() {
                "Allow" => COREWEBVIEW2_PERMISSION_STATE_ALLOW,
                "Block" => COREWEBVIEW2_PERMISSION_STATE_DENY,
                "Ask" => COREWEBVIEW2_PERMISSION_STATE_DEFAULT,
                _ => return Err("Unknown state"),
            };
            Ok((kind, state))
        })
        .transpose()?;
    let (tx, rx) = std::sync::mpsc::channel();
    page.with_webview(move |view| {
        let report = tx.clone();
        let start = || -> windows::core::Result<()> {
            unsafe {
                let profile = view
                    .controller()
                    .CoreWebView2()?
                    .cast::<ICoreWebView2_13>()?
                    .Profile()?
                    .cast::<ICoreWebView2Profile4>()?;
                if let Some((kind, state)) = change {
                    return profile.SetPermissionState(
                        kind,
                        &HSTRING::from(origin),
                        state,
                        &SetPermissionStateCompletedHandler::create(Box::new(move |result| {
                            let _ = tx.send(
                                result
                                    .map(|_| Permissions::new())
                                    .map_err(|e| e.to_string()),
                            );
                            Ok(())
                        })),
                    );
                }
                profile.GetNonDefaultPermissionSettings(
                    &GetNonDefaultPermissionSettingsCompletedHandler::create(Box::new(
                        move |result, list| {
                            let read = || -> windows::core::Result<Permissions> {
                                result?;
                                let mut values = Permissions::new();
                                let Some(list) = list else { return Ok(values) };
                                let mut count = 0;
                                list.Count(&mut count)?;
                                for i in 0..count {
                                    let item = list.GetValueAtIndex(i)?;
                                    let mut address = PWSTR::null();
                                    item.PermissionOrigin(&mut address)?;
                                    if take_pwstr(address).trim_end_matches('/') != origin {
                                        continue;
                                    }
                                    let mut kind = COREWEBVIEW2_PERMISSION_KIND(0);
                                    item.PermissionKind(&mut kind)?;
                                    if let Some((name, _)) = KINDS.iter().find(|(_, v)| *v == kind)
                                    {
                                        let mut state = COREWEBVIEW2_PERMISSION_STATE_DEFAULT;
                                        item.PermissionState(&mut state)?;
                                        let value = match state {
                                            COREWEBVIEW2_PERMISSION_STATE_ALLOW => "Allow",
                                            COREWEBVIEW2_PERMISSION_STATE_DENY => "Block",
                                            _ => "Ask",
                                        };
                                        values.insert(name.to_string(), value.into());
                                    }
                                }
                                Ok(values)
                            };
                            let _ = tx.send(read().map_err(|e| e.to_string()));
                            Ok(())
                        },
                    )),
                )
            }
        };
        if let Err(err) = start() {
            let _ = report.send(Err(err.to_string()));
        }
    })
    .map_err(|e| e.to_string())?;
    rx.recv_timeout(std::time::Duration::from_secs(15))
        .map_err(|e| e.to_string())?
}
