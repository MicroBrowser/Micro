use tauri::webview::{NewWindowResponse, PageLoadEvent};
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, webview::WebviewBuilder};

use super::constants::INTERNAL_HOST;
use super::layout::{apply_browser_bounds, content_bounds, tab_label, webview_background};
use super::payloads::OpenTabPayload;
use super::state;
use super::url::title_for;

#[derive(Default)]
pub struct PagePreferences(std::sync::Mutex<PageConfig>);

pub(super) fn reset_for_profile_switch(app: &AppHandle) {
    if let Ok(mut preferences) = app.state::<PagePreferences>().0.lock() {
        *preferences = PageConfig::default();
    }
}

#[derive(Default)]
struct PageConfig {
    options: super::tools::Options,
    bindings: std::collections::HashMap<String, String>,
    zoom: u32,
    navigation: std::collections::HashMap<u32, [bool; 2]>,
    failed: std::collections::HashSet<u32>,
    overrides: std::collections::HashMap<String, u32>,
}

pub fn navigation(app: &AppHandle) -> Result<std::collections::HashMap<u32, [bool; 2]>, String> {
    Ok(app
        .state::<PagePreferences>()
        .0
        .lock()
        .map_err(|e| e.to_string())?
        .navigation
        .clone())
}

pub fn failed_pages(app: &AppHandle) -> Result<Vec<u32>, String> {
    Ok(app
        .state::<PagePreferences>()
        .0
        .lock()
        .map_err(|e| e.to_string())?
        .failed
        .iter()
        .copied()
        .collect())
}

pub(crate) fn mark_failed(app: &AppHandle, id: u32) {
    if let Ok(mut config) = app.state::<PagePreferences>().0.lock() {
        config.failed.insert(id);
    }
    if let Some(view) = app.get_webview(&tab_label(id)) {
        let _ = view.hide();
    }
    let _ = app.emit("tab-load-state", (id, false));
    state::emit_snapshot(app);
}

pub fn set_page_zoom(app: &AppHandle, id: u32, zoom: u32) -> Result<(), String> {
    let label = tab_label(id);
    let page = app.get_webview(&label).ok_or("Missing tab")?;
    let zoom = zoom.clamp(50, 200);
    page.set_zoom(zoom as f64 / 100.0)
        .map_err(|e| e.to_string())?;
    let state = app.state::<PagePreferences>();
    let mut config = state.0.lock().map_err(|e| e.to_string())?;
    if zoom == config.zoom {
        config.overrides.remove(&label);
    } else {
        config.overrides.insert(label, zoom);
    }
    Ok(())
}

// Restrict the page bridge to a fixed script and known placement values.
pub fn split_guide(app: &AppHandle, id: u32, edge: Option<&str>) -> Result<(), String> {
    if let Some(zone) = edge {
        if !matches!(zone, "left" | "right" | "top" | "bottom" | "center")
            || state::active_id(app) != Some(id)
        {
            return Ok(());
        }
    }
    if let Some(view) = app.get_webview(&tab_label(id)) {
        let script = include_str!("../../../src/browser/splitGuide.js");
        view.eval(format!(
            "({script})({})",
            serde_json::to_string(&edge).unwrap()
        ))
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn apply_preferences(page: &tauri::Webview) -> Result<(), String> {
    let (bindings, zoom, options) = {
        let state = page.state::<PagePreferences>();
        let config = state.0.lock().map_err(|e| e.to_string())?;
        (
            !config.bindings.is_empty(),
            config
                .overrides
                .get(page.label())
                .copied()
                .unwrap_or(config.zoom),
            config.options,
        )
    };
    super::tools::apply(page, options);
    if bindings {
        #[cfg(not(windows))]
        {
            let state = page.state::<PagePreferences>();
            let json = serde_json::to_string(&state.0.lock().map_err(|e| e.to_string())?.bindings)
                .map_err(|e| e.to_string())?;
            page.eval(format!("window.__microBindings = {json};"))
                .map_err(|e| e.to_string())?;
        }
        page.set_zoom(zoom as f64 / 100.0)
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub fn configure_pages(
    app: &AppHandle,
    bindings: std::collections::HashMap<String, String>,
    zoom: u32,
    options: super::tools::Options,
) -> Result<(), String> {
    {
        let state = app.state::<PagePreferences>();
        let mut config = state.0.lock().map_err(|e| e.to_string())?;
        if config.zoom != zoom {
            config.overrides.clear();
        }
        config.zoom = zoom.clamp(50, 200);
        config.bindings = bindings;
        config.options = options;
    }
    for (label, page) in app.webviews() {
        if label.starts_with("tab-") {
            apply_preferences(&page)?;
        }
    }
    Ok(())
}

#[cfg(not(windows))]
const KEY_SCRIPT: &str = include_str!("shortcuts.js");
#[cfg(windows)]
const KEY_SCRIPT: &str = r#"
    window.addEventListener("keydown",event=>{
        if(event.key!=="/" || !event.isTrusted || event.isComposing || event.ctrlKey || event.altKey || event.metaKey ||
           event.target.isContentEditable || event.target.closest?.("input,textarea,select"))return;
        event.preventDefault();
        event.stopPropagation();
        send("address");
    },true);
"#;
#[cfg(windows)]
mod page_events;

fn page_signal(app: &AppHandle, id: u32, action: &str) {
    if action.starts_with("peek:") || action.starts_with("link-menu:") {
        let _ = super::peek::link(app, id, action);
        return;
    }
    match action {
        status if status.starts_with("playback:") => super::video::report(app, id, &status[9..]),
        "storage" => super::profile::record(app, id),
        "activate" => {
            if state::active_id(app) != Some(id)
                && state::snapshot(app).is_ok_and(|s| {
                    s.split
                        .is_some_and(|p| p.first_id == id || p.second_id == id)
                })
            {
                let _ = state::activate_tab(app, id);
                state::emit_snapshot(app);
            }
        }
        _ if state::active_id(app) == Some(id) => {
            if matches!(action, "address" | "find" | "newTab") {
                if let Some(main) = app.get_webview("main") {
                    let _ = main.set_focus();
                }
            }
            let _ = app.emit("browser-shortcut", action);
        }
        _ => {}
    }
}

pub fn load_page(app: &AppHandle, id: u32, url: String, dark: bool) -> Result<(), String> {
    load_page_with_activation(app, id, url, dark, true)
}

pub fn restore_page(app: &AppHandle, id: u32, url: String, dark: bool) -> Result<(), String> {
    load_page_with_activation(app, id, url, dark, false)
}

fn load_page_with_activation(
    app: &AppHandle,
    id: u32,
    url: String,
    dark: bool,
    activate: bool,
) -> Result<(), String> {
    super::video::restore(app, id)?;
    let label = tab_label(id);
    let parsed: tauri::Url = url.parse().map_err(|e| format!("invalid url: {e}"))?;
    let window = app
        .get_window("main")
        .ok_or_else(|| "main window not found".to_string())?;
    let (x, y, width, height) = content_bounds(&window)?;
    let background = webview_background(dark);
    if activate {
        state::activate_tab(app, id)?;
    }

    if let Some(webview) = app.get_webview(&label) {
        webview.navigate(parsed).map_err(|e| e.to_string())?;
        let _ = webview.set_background_color(Some(background));
        webview
            .set_position(tauri::LogicalPosition::new(x, y))
            .map_err(|e| e.to_string())?;
        webview
            .set_size(tauri::LogicalSize::new(width, height))
            .map_err(|e| e.to_string())?;
        sync_visible(app)?;
        if activate {
            webview.set_focus().map_err(|e| e.to_string())?;
        }
        return Ok(());
    }

    #[cfg(windows)]
    let _slot = super::sleep::residency::admit(app, id)?;
    #[cfg(not(windows))]
    let restored = std::sync::atomic::AtomicBool::new(!activate);
    let app_nav = app.clone();
    let app_keys = app.clone();
    let focus_owner = app.clone();
    let app_title = app.clone();
    let app_new_tab = app.clone();
    let token = uuid::Uuid::new_v4().to_string();
    #[cfg(windows)]
    let transport = r#"
        const channel = window.chrome.webview.hostObjects["micro_"+token];
        const emit = action => channel(action).catch(()=>{});
        let since=performance.now(), count=0;
        const send = action => {
          if (action.length>16384) return;
          const now=performance.now();
          if (now-since>=1000) { since=now; count=0; }
          if (++count<=64) emit(action);
        };
    "#;
    #[cfg(not(windows))]
    let transport = "const send = action => window.location.href='https://micro.internal/'+token+'/?action='+encodeURIComponent(action)";
    let links = include_str!("links.js");
    let scroll_defaults = include_str!("page_scroll.js");
    let playback = include_str!("playback.js");
    let script = format!(
        r#"
      (() => {{
        if (window !== window.top) return;
        const token = "{token}";
        {transport};
        {KEY_SCRIPT}
        {links}
        {scroll_defaults}
        {playback}
        window.addEventListener('pointerdown', event => {{ if (event.isTrusted) send('activate'); }}, true);
        window.addEventListener('load', async () => {{
          try {{
            if (localStorage.length || (await navigator.storage.estimate()).usage > 0) send('storage');
          }} catch {{}}
        }}, {{once:true}});
      }})();
    "#
    );
    // Install request filters before the first external resource can load.
    #[cfg(windows)]
    let initial = tauri::Url::parse("about:blank").unwrap();
    #[cfg(not(windows))]
    let initial = parsed;
    let private = state::private(app, id);
    let verified = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(!private));
    let allowed = verified.clone();
    let storage = super::profiles::active_web(app)?;
    let downloads = super::runtime_profile::scope(app).downloads.clone();
    let builder = WebviewBuilder::new(&label, WebviewUrl::External(initial))
        .data_directory(storage.directory)
        .incognito(private)
        .initialization_script(super::sleep::TRACK_INPUT)
        .background_color(background)
        .on_navigation(move |url| {
            if !allowed.load(std::sync::atomic::Ordering::Acquire) && url.as_str() != "about:blank"
            {
                return false;
            }
            if url.host_str() != Some(INTERNAL_HOST) {
                if super::focus::blocked(&focus_owner, url) {
                    let _ = focus_owner.emit("focus-blocked", ());
                    return false;
                }
                return true;
            }
            #[cfg(not(windows))]
            if url.path() == format!("/{token}/") {
                if let Some((_, action)) = url.query_pairs().find(|(key, _)| key == "action") {
                    page_signal(&app_keys, id, &action);
                }
            }
            false
        })
        .on_page_load(move |webview, payload| {
            if payload.url().as_str() == "about:blank"
                || payload.url().host_str() == Some(INTERNAL_HOST)
            {
                return;
            }
            match payload.event() {
                PageLoadEvent::Started => {
                    if super::video::current(&app_nav) == Some(id) {
                        let _ = super::video::restore(&app_nav, id);
                        let _ = sync_visible(&app_nav);
                    }
                    let retry = app_nav
                        .state::<PagePreferences>()
                        .0
                        .lock()
                        .is_ok_and(|mut config| config.failed.remove(&id));
                    if retry {
                        let _ = sync_visible(&app_nav);
                    }
                    let url = payload.url().to_string();
                    let title = title_for(&url);
                    let _ = app_nav.emit("tab-load-state", (id, true));
                    if state::set_url(&app_nav, id, url, title).is_ok() {
                        state::emit_snapshot(&app_nav);
                    }
                }
                PageLoadEvent::Finished => {
                    #[cfg(not(windows))]
                    if !restored.swap(false, std::sync::atomic::Ordering::Relaxed) {
                        super::recent::record(&app_nav, id, payload.url());
                    }
                    super::runtime_profile::scope(&app_nav)
                        .blocker
                        .clone()
                        .hide_banners(&webview, payload.url());
                    let _ = apply_preferences(&webview);
                    let _ = app_nav.emit("tab-load-state", (id, false));
                }
            }
        })
        .on_document_title_changed(move |_webview, title| {
            if title.is_empty() || title == "about:blank" {
                return;
            }
            if state::set_title(&app_title, id, title).is_ok() {
                state::emit_snapshot(&app_title);
            }
        })
        .on_download(move |view, event| private || super::downloads::event(&downloads, view, event))
        .on_new_window(move |url, _features| {
            if private {
                let _ = app_new_tab.emit("private-link", url.as_str());
                return NewWindowResponse::Deny;
            }
            let _ = app_new_tab.emit(
                "tab-open-request",
                OpenTabPayload {
                    url: url.to_string(),
                },
            );
            NewWindowResponse::Deny
        });

    let builder = match storage.identifier {
        Some(id) => builder.profile_identifier(id),
        None => builder,
    }
    .initialization_script(&script);
    #[cfg(windows)]
    // Micro owns the configurable inspector shortcut, including in debug builds.
    let builder = builder
        .devtools(false)
        .additional_browser_args(super::WEBVIEW_ARGS);
    window
        .add_child(
            builder,
            tauri::LogicalPosition::new(x, y),
            tauri::LogicalSize::new(width, height),
        )
        .map_err(|e| e.to_string())?;

    if let Some(webview) = app.get_webview(&label) {
        #[cfg(windows)]
        super::media::observe(app, id, &webview);
        #[cfg(windows)]
        webview
            .with_webview(move |view| unsafe {
                let Ok(core) = view.controller().CoreWebView2() else {
                    return;
                };
                // Network failures belong to the shell, including during a retry.
                if let Err(e) = core
                    .Settings()
                    .and_then(|s| s.SetIsBuiltInErrorPageEnabled(false))
                {
                    eprintln!("Could not disable built-in error pages: {e}");
                }
                if let Err(e) = super::runtime_profile::scope(&app_keys)
                    .blocker
                    .clone()
                    .attach(&core, view.environment())
                {
                    eprintln!("Request filter unavailable: {e}");
                }
                if let Err(e) = super::sleep::residency::watch(&app_keys, id, &core) {
                    eprintln!("renderer watchdog: {e}");
                }
                if let Err(e) = state::journey::attach(&app_keys, id, &core) {
                    eprintln!("Session tracking unavailable: {e}");
                }
                let owner = app_keys.clone();
                let changed =
                    webview2_com::HistoryChangedEventHandler::create(Box::new(move |sender, _| {
                        let Some(sender) = sender else { return Ok(()) };
                        let mut back = windows::core::BOOL::default();
                        let mut forward = windows::core::BOOL::default();
                        sender.CanGoBack(&mut back)?;
                        sender.CanGoForward(&mut forward)?;
                        let flags = [back.as_bool(), forward.as_bool()];
                        let changed =
                            owner
                                .state::<PagePreferences>()
                                .0
                                .lock()
                                .is_ok_and(|mut prefs| {
                                    prefs.navigation.insert(id, flags) != Some(flags)
                                });
                        if changed {
                            state::emit_snapshot(&owner);
                        }
                        Ok(())
                    }));
                let mut history_token = 0;
                let _ = core.add_HistoryChanged(&changed, &mut history_token);
                let reporter = app_keys.clone();
                let restored = std::sync::atomic::AtomicBool::new(!activate);
                let completion = webview2_com::NavigationCompletedEventHandler::create(Box::new(
                    move |sender, args| {
                        use webview2_com::Microsoft::Web::WebView2::Win32::*;
                        if let Some(args) = args {
                            let mut success = windows::core::BOOL::default();
                            let mut status = COREWEBVIEW2_WEB_ERROR_STATUS::default();
                            args.IsSuccess(&mut success)?;
                            args.WebErrorStatus(&mut status)?;
                            if success.as_bool() {
                                if let Some(sender) = sender {
                                    let mut source = windows::core::PWSTR::null();
                                    sender.Source(&mut source)?;
                                    if let Ok(url) =
                                        tauri::Url::parse(&webview2_com::take_pwstr(source))
                                    {
                                        if matches!(url.scheme(), "http" | "https")
                                            && !restored
                                                .swap(false, std::sync::atomic::Ordering::Relaxed)
                                        {
                                            super::recent::record(&reporter, id, &url);
                                        }
                                    }
                                }
                            } else if matches!(
                                status,
                                COREWEBVIEW2_WEB_ERROR_STATUS_UNKNOWN
                                    | COREWEBVIEW2_WEB_ERROR_STATUS_CONNECTION_ABORTED
                                    | COREWEBVIEW2_WEB_ERROR_STATUS_CONNECTION_RESET
                                    | COREWEBVIEW2_WEB_ERROR_STATUS_REDIRECT_FAILED
                                    | COREWEBVIEW2_WEB_ERROR_STATUS_UNEXPECTED_ERROR
                                    | COREWEBVIEW2_WEB_ERROR_STATUS_CANNOT_CONNECT
                                    | COREWEBVIEW2_WEB_ERROR_STATUS_DISCONNECTED
                                    | COREWEBVIEW2_WEB_ERROR_STATUS_HOST_NAME_NOT_RESOLVED
                                    | COREWEBVIEW2_WEB_ERROR_STATUS_SERVER_UNREACHABLE
                                    | COREWEBVIEW2_WEB_ERROR_STATUS_TIMEOUT
                            ) {
                                // A server response such as a custom 404 can still contain a usable page.
                                use windows::core::Interface;
                                let mut code = 0;
                                if args
                                    .cast::<ICoreWebView2NavigationCompletedEventArgs2>()
                                    .and_then(|a| a.HttpStatusCode(&mut code))
                                    .is_ok()
                                    && code >= 400
                                {
                                    return Ok(());
                                }
                                mark_failed(&reporter, id);
                            }
                        }
                        Ok(())
                    },
                ));
                let mut completed = 0;
                let _ = core.add_NavigationCompleted(&completion, &mut completed);
                if let Err(e) = page_events::shortcuts(&view.controller(), app_keys.clone(), id) {
                    eprintln!("native shortcuts: {e}");
                }
                if let Err(e) = page_events::attach(&core, app_keys, id, token) {
                    eprintln!("page signals: {e}");
                }
            })
            .map_err(|e| e.to_string())?;
        #[cfg(windows)]
        if private {
            webview
                .with_webview(move |v| unsafe {
                    use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2_13;
                    use windows::core::Interface;
                    let mut enabled = Default::default();
                    if v.controller()
                        .CoreWebView2()
                        .and_then(|c| c.cast::<ICoreWebView2_13>())
                        .and_then(|c| c.Profile())
                        .and_then(|p| p.IsInPrivateModeEnabled(&mut enabled))
                        .is_ok()
                        && enabled.as_bool()
                    {
                        verified.store(true, std::sync::atomic::Ordering::Release);
                    }
                })
                .map_err(|e| e.to_string())?;
        }
        apply_preferences(&webview)?;
        #[cfg(windows)]
        webview.navigate(parsed).map_err(|e| e.to_string())?;
        sync_visible(app)?;
        #[cfg(windows)]
        super::sleep::residency::trim(app, false)?;
        if activate {
            webview.set_focus().map_err(|e| e.to_string())?;
        }
    }

    Ok(())
}

pub fn activate(app: &AppHandle, id: u32) -> Result<(), String> {
    super::video::restore(app, id)?;
    state::activate_tab(app, id)?;
    sync_visible(app)?;
    let blocked = state::tabs(app)?.iter().any(|tab| {
        tab.id == id
            && tauri::Url::parse(&tab.url).is_ok_and(|url| super::focus::blocked(app, &url))
    });
    if !blocked && app.get_webview(&tab_label(id)).is_some() {
        if let Some(webview) = app.get_webview(&tab_label(id)) {
            webview.set_focus().map_err(|e| e.to_string())?;
        }
    } else if let Some(main) = app.get_webview("main") {
        main.set_focus().map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub fn sync_visible(app: &AppHandle) -> Result<(), String> {
    let state = state::snapshot(app)?;
    let mut visible: Vec<u32> = state.split.as_ref().map_or_else(
        || vec![state.active_id],
        |split| vec![split.first_id, split.second_id],
    );
    visible.retain(|id| {
        !state.tabs.iter().any(|tab| {
            tab.id == *id
                && tauri::Url::parse(&tab.url).is_ok_and(|url| super::focus::blocked(app, &url))
        })
    });
    let player = super::video::current(app);
    if let Some(id) = player {
        visible.push(id);
    }
    let wake = super::sleep::observe(app, &state, &visible)?;
    for tab in wake {
        if let Err(error) = restore_page(app, tab.id, tab.url, false) {
            super::sleep::mark(app, tab.id);
            mark_failed(app, tab.id);
            eprintln!("Failed to wake tab {}: {error}", tab.id);
        }
    }
    let failed = failed_pages(app)?;
    let preview = super::search::open(app) || app.get_webview("peek").is_some();
    for (label, view) in app.webviews() {
        if let Some(id) = label
            .strip_prefix("tab-")
            .and_then(|value| value.parse::<u32>().ok())
        {
            if player == Some(id) {
                continue;
            }
            if visible.contains(&id) && !failed.contains(&id) && !preview {
                view.show().map_err(|e| e.to_string())?;
            } else {
                view.hide().map_err(|e| e.to_string())?;
            }
        }
    }
    if let Some(window) = app.get_window("main") {
        apply_browser_bounds(&window, &state)?;
    }
    Ok(())
}

pub fn close_webview(app: &AppHandle, id: u32) -> Result<(), String> {
    super::video::restore(app, id)?;
    {
        let prefs = app.state::<PagePreferences>();
        let mut config = prefs.0.lock().map_err(|e| e.to_string())?;
        config.overrides.remove(&tab_label(id));
        config.navigation.remove(&id);
        config.failed.remove(&id);
    }
    if let Some(webview) = app.get_webview(&tab_label(id)) {
        webview.close().map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub fn set_background(app: &AppHandle, dark: bool) -> Result<(), String> {
    let color = webview_background(dark);
    for (webview_label, webview) in app.webviews() {
        if webview_label.starts_with("tab-") {
            let _ = webview.set_background_color(Some(color));
        }
    }
    Ok(())
}

pub fn hide_all(app: &AppHandle) -> Result<(), String> {
    for (webview_label, webview) in app.webviews() {
        if webview_label.starts_with("tab-")
            && super::video::current(app).is_none_or(|id| tab_label(id) != webview_label)
        {
            webview.hide().map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

pub fn reload(app: &AppHandle, id: u32, hard: bool) -> Result<(), String> {
    if failed_pages(app)?.contains(&id) {
        if let Some(tab) = state::snapshot(app)?.tabs.into_iter().find(|t| t.id == id) {
            return load_page(app, id, tab.url, false);
        }
    }
    if let Some(webview) = app.get_webview(&tab_label(id)) {
        #[cfg(windows)]
        if hard {
            use webview2_com::CallDevToolsProtocolMethodCompletedHandler;
            use windows::core::w;
            return webview
                .with_webview(|view| unsafe {
                    let result = view.controller().CoreWebView2().and_then(|core| {
                        core.CallDevToolsProtocolMethod(
                            w!("Page.reload"),
                            w!(r#"{"ignoreCache":true}"#),
                            &CallDevToolsProtocolMethodCompletedHandler::create(Box::new(
                                |status, _| status,
                            )),
                        )
                    });
                    if let Err(e) = result {
                        eprintln!("Reload without cache failed: {e}");
                    }
                })
                .map_err(|e| e.to_string());
        }
        #[cfg(not(windows))]
        if hard {
            return webview
                .eval("location.reload(true)")
                .map_err(|e| e.to_string());
        }
        webview.reload().map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub fn stop(app: &AppHandle, id: u32) -> Result<(), String> {
    if let Some(webview) = app.get_webview(&tab_label(id)) {
        #[cfg(windows)]
        webview
            .with_webview(|view| unsafe {
                if let Ok(core) = view.controller().CoreWebView2() {
                    let _ = core.Stop();
                }
            })
            .map_err(|e| e.to_string())?;
        #[cfg(not(windows))]
        webview.eval("window.stop()").map_err(|e| e.to_string())?;
        let _ = app.emit("tab-load-state", (id, false));
    }
    Ok(())
}

pub fn find(app: &AppHandle, id: u32, query: String, backwards: bool) -> Result<(), String> {
    if let Some(webview) = app.get_webview(&tab_label(id)) {
        let query = serde_json::to_string(&query).map_err(|e| e.to_string())?;
        let script = if query == "\"\"" {
            "window.getSelection()?.removeAllRanges()".to_string()
        } else {
            format!("window.find({query}, false, {backwards}, true, false, false, false)")
        };
        webview.eval(script).map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub fn history(app: &AppHandle, id: u32, delta: i32) -> Result<(), String> {
    #[cfg(windows)]
    if let Some(url) = state::journey::fallback(app, id, delta)? {
        return load_page(app, id, url, false);
    }
    if let Some(webview) = app.get_webview(&tab_label(id)) {
        #[cfg(windows)]
        return webview
            .with_webview(move |view| unsafe {
                if let Ok(core) = view.controller().CoreWebView2() {
                    let _ = if delta < 0 {
                        core.GoBack()
                    } else {
                        core.GoForward()
                    };
                }
            })
            .map_err(|e| e.to_string());
        #[cfg(not(windows))]
        let script = if delta < 0 {
            "history.back()"
        } else {
            "history.forward()"
        };
        #[cfg(not(windows))]
        webview.eval(script).map_err(|e| e.to_string())?;
    }
    Ok(())
}
