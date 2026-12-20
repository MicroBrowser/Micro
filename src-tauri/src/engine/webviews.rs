use tauri::webview::{NewWindowResponse, PageLoadEvent};
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, webview::WebviewBuilder};

use super::constants::INTERNAL_HOST;
use super::layout::{apply_browser_bounds, content_bounds, tab_label, webview_background};
use super::payloads::OpenTabPayload;
use super::state;
use super::url::title_for;

#[derive(Default)]
pub struct PagePreferences(std::sync::Mutex<PageConfig>);

#[derive(Default)]
struct PageConfig {
    bindings: String,
    zoom: u32,
    overrides: std::collections::HashMap<String, u32>,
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

fn apply_preferences(page: &tauri::Webview) -> Result<(), String> {
    let (bindings, zoom) = {
        let state = page.state::<PagePreferences>();
        let config = state.0.lock().map_err(|e| e.to_string())?;
        (
            config.bindings.clone(),
            config
                .overrides
                .get(page.label())
                .copied()
                .unwrap_or(config.zoom),
        )
    };
    if !bindings.is_empty() {
        page.eval(format!("window.__microBindings = {bindings};"))
            .map_err(|e| e.to_string())?;
        page.set_zoom(zoom as f64 / 100.0)
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub fn configure_pages(
    app: &AppHandle,
    bindings: std::collections::HashMap<String, String>,
    zoom: u32,
) -> Result<(), String> {
    let json = serde_json::to_string(&bindings).map_err(|e| e.to_string())?;
    {
        let state = app.state::<PagePreferences>();
        let mut config = state.0.lock().map_err(|e| e.to_string())?;
        if config.zoom != zoom {
            config.overrides.clear();
        }
        config.zoom = zoom.clamp(50, 200);
        config.bindings = json;
    }
    for (label, page) in app.webviews() {
        if label.starts_with("tab-") {
            apply_preferences(&page)?;
        }
    }
    Ok(())
}

const KEY_SCRIPT: &str = include_str!("shortcuts.js");

#[cfg(windows)]
#[derive(serde::Deserialize)]
struct Signal {
    micro: String,
    action: String,
}

fn page_signal(app: &AppHandle, id: u32, action: &str) {
    match action {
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

    let restored = std::sync::atomic::AtomicBool::new(!activate);
    let app_nav = app.clone();
    let app_keys = app.clone();
    let app_title = app.clone();
    let app_new_tab = app.clone();
    let token = uuid::Uuid::new_v4().to_string();
    #[cfg(windows)]
    // The runtime's earlier WebMessageReceived listener reads strings. An object
    // fails that conversion and can prevent delivery to subsequent listeners.
    let transport = "window.chrome.webview.postMessage(JSON.stringify({micro:token,action}))";
    #[cfg(not(windows))]
    let transport =
        "window.location.href='https://micro.internal/'+token+'/'+encodeURIComponent(action)";
    let scroll_defaults = include_str!("page_scroll.js");
    let script = format!(
        r#"
      (() => {{
        if (window !== window.top) return;
        const token = "{token}";
        const send = action => {{ {transport}; }};
        {KEY_SCRIPT}
        {scroll_defaults}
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
    let builder = WebviewBuilder::new(&label, WebviewUrl::External(initial))
        .initialization_script(super::sleep::TRACK_INPUT)
        .initialization_script(&script)
        .background_color(background)
        .on_navigation(move |url| {
            if url.host_str() != Some(INTERNAL_HOST) {
                return true;
            }
            #[cfg(not(windows))]
            if let Some(action) = url.path().strip_prefix(&format!("/{token}/")) {
                page_signal(&app_keys, id, action);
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
                    let url = payload.url().to_string();
                    let title = title_for(&url);
                    let _ = app_nav.emit("tab-load-state", (id, true));
                    if state::set_url(&app_nav, id, url, title).is_ok() {
                        state::emit_snapshot(&app_nav);
                    }
                }
                PageLoadEvent::Finished => {
                    if !restored.swap(false, std::sync::atomic::Ordering::Relaxed) {
                        super::recent::record(&app_nav, id, payload.url());
                    }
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
        .on_download(super::downloads::event)
        .on_new_window(move |url, _features| {
            let _ = app_new_tab.emit(
                "tab-open-request",
                OpenTabPayload {
                    url: url.to_string(),
                },
            );
            NewWindowResponse::Deny
        });

    window
        .add_child(
            builder,
            tauri::LogicalPosition::new(x, y),
            tauri::LogicalSize::new(width, height),
        )
        .map_err(|e| e.to_string())?;

    if let Some(webview) = app.get_webview(&label) {
        #[cfg(windows)]
        webview
            .with_webview(move |view| unsafe {
                use webview2_com::{WebMessageReceivedEventHandler, take_pwstr};
                let Ok(core) = view.controller().CoreWebView2() else {
                    return;
                };
                if let Err(e) = app_keys
                    .state::<super::blocker::Blocker>()
                    .attach(&core, view.environment())
                {
                    eprintln!("Request filter unavailable: {e}");
                }
                let handler = WebMessageReceivedEventHandler::create(Box::new(move |_, args| {
                    let Some(args) = args else { return Ok(()) };
                    let mut json = windows::core::PWSTR::null();
                    if args.TryGetWebMessageAsString(&mut json).is_err() {
                        return Ok(());
                    }
                    if let Ok(message) = serde_json::from_str::<Signal>(&take_pwstr(json)) {
                        if message.micro == token {
                            page_signal(&app_keys, id, &message.action);
                        }
                    }
                    Ok(())
                }));
                let mut registration = 0;
                if let Err(e) = core.add_WebMessageReceived(&handler, &mut registration) {
                    eprintln!("page signals: {e}");
                }
            })
            .map_err(|e| e.to_string())?;
        #[cfg(windows)]
        webview.navigate(parsed).map_err(|e| e.to_string())?;
        sync_visible(app)?;
        if activate {
            webview.set_focus().map_err(|e| e.to_string())?;
        }
    }

    Ok(())
}

pub fn activate(app: &AppHandle, id: u32) -> Result<(), String> {
    state::activate_tab(app, id)?;
    sync_visible(app)?;
    if app.get_webview(&tab_label(id)).is_some() {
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
    let visible: Vec<u32> = state.split.as_ref().map_or_else(
        || vec![state.active_id],
        |split| vec![split.first_id, split.second_id],
    );
    let wake = super::sleep::observe(app, &state, &visible)?;
    for tab in wake {
        if let Err(error) = restore_page(app, tab.id, tab.url, false) {
            super::sleep::mark(app, tab.id);
            return Err(error);
        }
    }
    for (label, view) in app.webviews() {
        if let Some(id) = label
            .strip_prefix("tab-")
            .and_then(|value| value.parse::<u32>().ok())
        {
            if visible.contains(&id) {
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
    app.state::<PagePreferences>()
        .0
        .lock()
        .map_err(|e| e.to_string())?
        .overrides
        .remove(&tab_label(id));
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
        if webview_label.starts_with("tab-") {
            webview.hide().map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

pub fn reload(app: &AppHandle, id: u32, hard: bool) -> Result<(), String> {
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
    if let Some(webview) = app.get_webview(&tab_label(id)) {
        let script = if delta < 0 {
            "history.back()"
        } else {
            "history.forward()"
        };
        webview.eval(script).map_err(|e| e.to_string())?;
    }
    Ok(())
}
