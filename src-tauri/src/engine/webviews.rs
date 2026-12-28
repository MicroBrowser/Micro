use super::ShellEmitter;
#[cfg(not(windows))]
use tauri::webview::NewWindowResponse;
use tauri::webview::PageLoadEvent;
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, webview::WebviewBuilder};

use super::constants::INTERNAL_HOST;
use super::layout::{PAGE_CANVAS, apply_browser_bounds, content_bounds, tab_label};
#[cfg(not(windows))]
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
    #[cfg(windows)]
    glass: bool,
    #[cfg(windows)]
    themes: std::collections::HashMap<String, PageTheme>,
    options: super::tools::Options,
    bindings: std::collections::HashMap<String, String>,
    zoom: u32,
    navigation: std::collections::HashMap<u32, [bool; 2]>,
    failed: std::collections::HashMap<u32, FailureReason>,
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

#[derive(Clone, Copy, Debug, serde::Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum FailureReason {
    Offline,
    HostNotFound,
    TimedOut,
    Unreachable,
    Redirect,
    Other,
}

#[cfg(windows)]
fn navigation_failure(
    status: webview2_com::Microsoft::Web::WebView2::Win32::COREWEBVIEW2_WEB_ERROR_STATUS,
) -> Option<FailureReason> {
    use webview2_com::Microsoft::Web::WebView2::Win32::*;
    Some(match status {
        COREWEBVIEW2_WEB_ERROR_STATUS_DISCONNECTED => FailureReason::Offline,
        COREWEBVIEW2_WEB_ERROR_STATUS_HOST_NAME_NOT_RESOLVED => FailureReason::HostNotFound,
        COREWEBVIEW2_WEB_ERROR_STATUS_TIMEOUT => FailureReason::TimedOut,
        COREWEBVIEW2_WEB_ERROR_STATUS_REDIRECT_FAILED => FailureReason::Redirect,
        COREWEBVIEW2_WEB_ERROR_STATUS_CANNOT_CONNECT
        | COREWEBVIEW2_WEB_ERROR_STATUS_SERVER_UNREACHABLE
        | COREWEBVIEW2_WEB_ERROR_STATUS_CONNECTION_ABORTED
        | COREWEBVIEW2_WEB_ERROR_STATUS_CONNECTION_RESET => FailureReason::Unreachable,
        COREWEBVIEW2_WEB_ERROR_STATUS_UNKNOWN | COREWEBVIEW2_WEB_ERROR_STATUS_UNEXPECTED_ERROR => {
            FailureReason::Other
        }
        _ => return None,
    })
}

#[cfg(all(test, windows))]
#[test]
fn navigation_failures_distinguish_dns_from_disconnects() {
    use webview2_com::Microsoft::Web::WebView2::Win32::*;
    assert_eq!(
        navigation_failure(COREWEBVIEW2_WEB_ERROR_STATUS_DISCONNECTED),
        Some(FailureReason::Offline)
    );
    assert_eq!(
        navigation_failure(COREWEBVIEW2_WEB_ERROR_STATUS_HOST_NAME_NOT_RESOLVED),
        Some(FailureReason::HostNotFound)
    );
    assert_eq!(
        navigation_failure(COREWEBVIEW2_WEB_ERROR_STATUS_OPERATION_CANCELED),
        None
    );
}

pub fn failed_pages(
    app: &AppHandle,
) -> Result<std::collections::HashMap<u32, FailureReason>, String> {
    Ok(app
        .state::<PagePreferences>()
        .0
        .lock()
        .map_err(|e| e.to_string())?
        .failed
        .clone())
}

pub(crate) fn mark_failed(app: &AppHandle, id: u32) {
    record_failure(app, id, FailureReason::Other);
}

fn record_failure(app: &AppHandle, id: u32, reason: FailureReason) {
    if let Ok(mut config) = app.state::<PagePreferences>().0.lock() {
        config.failed.insert(id, reason);
    }
    if let Some(view) = app.get_webview(&tab_label(id)) {
        let _ = view.hide();
    }
    let _ = app.emit_shell("tab-load-state", (id, false));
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

#[tauri::command]
pub fn page_pet(
    webview: tauri::Webview,
    id: u32,
    config: Option<serde_json::Value>,
) -> Result<(), String> {
    if webview.label() != "main" {
        return Err("Only the shell can place a pet".into());
    }
    let app = webview.app_handle();
    let Some(view) = app.get_webview(&tab_label(id)) else {
        return Ok(());
    };
    if config.is_none() {
        return view
            .eval("window[Symbol.for('micro.page.pet')]?.()")
            .map_err(|e| e.to_string());
    }
    if state::active_id(app) != Some(id) {
        return Ok(());
    }
    let script = include_str!("../../../src/browser/pagePet.js");
    let css = serde_json::to_string(include_str!("../../../src/browser/petRig.css")).unwrap();
    let physics = include_str!("../../../src/browser/petFlight.js");
    let formation = include_str!("../../../src/browser/flock.js");
    let flock = formation.split_once("export ").expect("flock function").1;
    let flight = physics.split_once("export ").expect("flight function").1;
    let data = serde_json::to_string(&config).map_err(|e| e.to_string())?;
    view.eval(format!("({script})({data},{css},{flight},{flock})"))
        .map_err(|e| e.to_string())
}

#[cfg(windows)]
struct PageTheme {
    mode: super::tools::Mode,
    origin: String,
    recolored: std::sync::Arc<std::sync::atomic::AtomicBool>,
}

#[cfg(windows)]
fn apply_theme(page: &tauri::Webview, url: &tauri::Url, loaded: bool) {
    use super::tools::Mode;
    use std::sync::Arc;
    let state = page.state::<PagePreferences>();
    let Ok(mut config) = state.0.lock() else {
        return;
    };
    let mode = config.options.mode(url);
    if loaded && url.host_str() == Some("docs.google.com") {
        let enabled = mode == Mode::Docs;
        let script = include_str!("docs-paper.js");
        let _ = page.eval(format!("({script})({enabled})"));
    }
    let previous = config.themes.get(page.label());
    let changed = mode != previous.map(|entry| entry.mode).unwrap_or_default();
    if !changed && mode != Mode::Auto {
        return;
    }
    // Computed CSS colors are original even under Chromium's paint override.
    // Keep the fallback within one origin until a new sample says otherwise.
    let origin = url.origin().ascii_serialization();
    let was_darkened =
        previous.is_some_and(|entry| entry.recolored.load(std::sync::atomic::Ordering::Relaxed));
    let darken = mode == Mode::Force
        || (mode == Mode::Auto
            && !changed
            && was_darkened
            && previous.is_some_and(|entry| entry.origin == origin));
    let recolored = Arc::new(std::sync::atomic::AtomicBool::new(darken));
    let current = Arc::downgrade(&recolored);
    // Replacing the token invalidates probes from earlier navigations.
    config.themes.insert(
        page.label().into(),
        PageTheme {
            mode,
            origin,
            recolored,
        },
    );
    drop(config);
    let probe = loaded && mode == Mode::Auto;
    let repaint = (darken != was_darkened).then_some(darken);
    if changed || probe || repaint.is_some() {
        super::tools::theme(page, mode, changed, probe, repaint, current);
    }
}

pub(super) fn share_playing(app: &AppHandle) -> bool {
    app.state::<PagePreferences>()
        .0
        .lock()
        .is_ok_and(|config| config.options.share_playing)
}

pub fn adjacent_tabs(app: &AppHandle) -> bool {
    app.state::<PagePreferences>()
        .0
        .lock()
        .is_ok_and(|config| config.options.adjacent_tabs)
}

pub fn confirm_close(app: &AppHandle, window: bool) -> bool {
    let Some(config) = app.try_state::<PagePreferences>() else {
        return true;
    };
    let enabled = config.0.lock().is_ok_and(|c| {
        if window {
            c.options.ask_many
        } else {
            c.options.ask_last
        }
    });
    if !enabled {
        return true;
    }
    let Ok(state) = state::snapshot(app) else {
        return true;
    };
    let count = state.tabs.len();
    if (window && count < 2) || (!window && count != 1) {
        return true;
    }
    let ids: Vec<_> = state.tabs.iter().map(|tab| tab.id).collect();
    if let Some(shell) = app.get_webview("main") {
        let _ = shell.set_focus();
    }
    let _ = app.emit_shell("confirm-close", (window, state.icon_scope, ids));
    false
}

#[derive(PartialEq)]
enum PreferenceTarget {
    Controller,
    Document,
    ResetDocument,
}

fn apply_preferences(page: &tauri::Webview, target: PreferenceTarget) -> Result<(), String> {
    let (bindings, zoom, options, progress, warmth) = {
        let state = page.state::<PagePreferences>();
        let config = state.0.lock().map_err(|e| e.to_string())?;
        (
            !config.bindings.is_empty(),
            config
                .overrides
                .get(page.label())
                .copied()
                .unwrap_or(config.zoom),
            config.options.strict,
            config.options.reading_progress,
            config.options.warmth.min(35),
        )
    };
    super::tools::apply(page, options);
    // Apply protection and zoom before navigation. Document scripts only
    // affect the page that receives them, so skip the temporary about:blank.
    if target != PreferenceTarget::Controller {
        let clear_disabled = target == PreferenceTarget::ResetDocument;
        if warmth > 0 || clear_disabled {
            let _ = page.eval(include_str!("night.js").replace("WARMTH", &warmth.to_string()));
        }
        if progress || clear_disabled {
            page.eval(format!(
                "window.dispatchEvent(new CustomEvent('micro-reading',{{detail:{progress}}}))"
            ))
            .map_err(|e| e.to_string())?;
        }
    }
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
    let turn_off_reading = {
        let state = app.state::<PagePreferences>();
        let mut config = state.0.lock().map_err(|e| e.to_string())?;
        if config.zoom != zoom {
            config.overrides.clear();
        }
        config.zoom = zoom.clamp(50, 200);
        config.bindings = bindings;
        let disabled = (config.options.reading_progress && !options.reading_progress)
            || (config.options.warmth > 0 && options.warmth == 0);
        config.options = options;
        disabled
    };
    for (label, page) in app.webviews() {
        if label.starts_with("tab-") {
            #[cfg(windows)]
            if let Ok(url) = page.url() {
                apply_theme(&page, &url, true);
            }
            apply_preferences(
                &page,
                if turn_off_reading {
                    PreferenceTarget::ResetDocument
                } else {
                    PreferenceTarget::Document
                },
            )?;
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
    if super::media::retained(app, id) {
        return;
    }
    if let Some(message) = action.strip_prefix("hide-rule:") {
        super::runtime_profile::scope(app)
            .hidden
            .receive(app, id, message);
        return;
    }
    if action.starts_with("peek:") || action.starts_with("link-menu:") {
        let _ = super::peek::link(app, id, action);
        return;
    }
    match action {
        status if status.starts_with("playback:") => super::video::report(app, id, &status[9..]),
        "storage" => super::profile::record(app, id),
        "ctrl-down" | "ctrl-up" => {
            if state::active_id(app) == Some(id) {
                let _ = app.emit_shell("tab-hints", action == "ctrl-down");
            }
        }
        value if value.starts_with("read:") => {
            if let Ok(percent @ 0..=100) = value[5..].parse::<u8>() {
                if state::active_id(app) == Some(id) {
                    let _ = app.emit_shell("reading", (id, percent));
                }
            }
        }
        "petMenu" if state::active_id(app) == Some(id) => {
            if let Some(window) = app.get_window("main") {
                let _ = super::desktop_pet::show_menu(&window);
            }
        }
        value if value.starts_with("pet-at:") && state::active_id(app) == Some(id) => {
            if let Some((x, y)) = value[7..].split_once(',') {
                if let (Ok(x @ 0..=1000), Ok(y @ 0..=1000)) = (x.parse::<u16>(), y.parse::<u16>()) {
                    if let Some(main) = app.get_webview("main") {
                        let _ = main.set_focus();
                    }
                    let _ = app.emit_shell("pet-at", (id, x, y));
                }
            }
        }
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
            if matches!(
                action,
                "address" | "find" | "newTab" | "siteStyle" | "searchTabs"
            ) {
                if let Some(main) = app.get_webview("main") {
                    let _ = main.set_focus();
                }
            }
            let _ = app.emit_shell("browser-shortcut", action);
        }
        _ => {}
    }
}

pub fn load_page(app: &AppHandle, id: u32, url: String) -> Result<(), String> {
    load_page_with_activation(app, id, url, true)
}

fn restore_page(app: &AppHandle, id: u32, url: String) -> Result<(), String> {
    #[cfg(windows)]
    {
        // The shell's WebView2 environment belongs to the UI thread. Dispatch
        // before looking it up so async tab switches can reuse it too. Wait
        // for creation before sync_visible sizes and reveals the selected panes.
        let owner = app.clone();
        let (send, receive) = std::sync::mpsc::channel();
        app.run_on_main_thread(move || {
            let _ = send.send(load_page_with_activation(&owner, id, url, false));
        })
        .map_err(|e| e.to_string())?;
        receive.recv().map_err(|e| e.to_string())?
    }
    #[cfg(not(windows))]
    load_page_with_activation(app, id, url, false)
}

fn load_page_with_activation(
    app: &AppHandle,
    id: u32,
    url: String,
    activate: bool,
) -> Result<(), String> {
    super::video::restore(app, id)?;
    let label = tab_label(id);
    let parsed: tauri::Url = url.parse().map_err(|e| format!("invalid url: {e}"))?;
    let window = app
        .get_window("main")
        .ok_or_else(|| "main window not found".to_string())?;
    let background = PAGE_CANVAS;
    if activate {
        state::activate_tab(app, id)?;
    }

    if let Some(webview) = app.get_webview(&label) {
        webview.navigate(parsed).map_err(|e| e.to_string())?;
        if activate {
            sync_visible(app)?;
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
    #[cfg(not(windows))]
    let app_new_tab = app.clone();
    let token = uuid::Uuid::new_v4().to_string();
    #[cfg(windows)]
    let transport = include_str!("webview2_transport.js");
    #[cfg(not(windows))]
    let transport = "const send = action => window.location.href='https://micro.internal/'+token+'/?action='+encodeURIComponent(action)";
    let links = include_str!("links.js");
    let native_link_menu = cfg!(windows);
    let scroll_defaults = include_str!("page_scroll.js");
    let playback = include_str!("playback.js");
    let indicators = include_str!("indicators.js");
    // WebView2 waits for each document script registration. Install the
    // frame guard and the top-level bridge in one round trip on Windows.
    #[cfg(windows)]
    let input = super::sleep::TRACK_INPUT;
    #[cfg(windows)]
    let frame_signal = uuid::Uuid::new_v4().to_string();
    #[cfg(windows)]
    let popup_input = format!(
        "const frameSignal = '{frame_signal}';\n{}",
        include_str!("popup_input.js")
    );
    #[cfg(not(windows))]
    let popup_input = "";
    #[cfg(not(windows))]
    let input = "";
    let script = format!(
        r#"{input}
      (() => {{
        {popup_input}
        if (window !== window.top) return;
        const token = "{token}";
        {transport};
        {KEY_SCRIPT}
        const nativeLinkMenu = {native_link_menu};
        {links}
        {scroll_defaults}
        {playback}
        {indicators}
        window.addEventListener('click', event => {{
          if (event.isTrusted && event[Symbol.for('micro.pet.click')]) {{
            const point = event[Symbol.for('micro.pet.click')];
            send('pet-at:' + point[0] + ',' + point[1]);
          }}
        }});
        window.addEventListener('contextmenu', event => {{
          if (event.isTrusted && event[Symbol.for('micro.pet.menu')]) send('petMenu');
        }});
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
    #[cfg(windows)]
    let environment = super::profiles::page_environment(&storage.directory, private);
    let scope = super::runtime_profile::scope(app);
    let downloads = scope.downloads.clone();
    let download_owner = app.clone();
    let hidden = scope.hidden.clone();
    let styles = scope.styles.clone();
    let channel = token.clone();
    // Only the empty controller should show the window backdrop. Restore a
    // solid canvas at WebView2 ContentLoading, before the site starts drawing.
    #[cfg(windows)]
    let clear = app
        .state::<PagePreferences>()
        .0
        .lock()
        .is_ok_and(|config| config.glass);
    #[cfg(windows)]
    let blank = std::sync::atomic::AtomicBool::new(clear);
    #[cfg(windows)]
    let background = if clear {
        tauri::window::Color(0, 0, 0, 0)
    } else {
        background
    };
    let builder = WebviewBuilder::new(&label, WebviewUrl::External(initial))
        // Let WebView2 deliver native file drops to the site's HTML drop targets.
        .disable_drag_drop_handler()
        .data_directory(storage.directory)
        .incognito(private)
        .background_color(background)
        .on_navigation(move |url| {
            if super::media::retained(&focus_owner, id) {
                return false;
            }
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
            if super::media::retained(&app_nav, id) {
                return;
            }
            if payload.url().as_str() == "about:blank"
                || payload.url().host_str() == Some(INTERNAL_HOST)
            {
                return;
            }
            match payload.event() {
                PageLoadEvent::Started => {
                    #[cfg(windows)]
                    if blank.swap(false, std::sync::atomic::Ordering::Relaxed) {
                        let _ = webview.set_background_color(Some(PAGE_CANVAS));
                    }
                    hidden.navigating(id);
                    #[cfg(windows)]
                    apply_theme(&webview, payload.url(), false);
                    if super::video::current(&app_nav) == Some(id) {
                        let _ = super::video::restore(&app_nav, id);
                        let _ = sync_visible(&app_nav);
                    }
                    let retry = app_nav
                        .state::<PagePreferences>()
                        .0
                        .lock()
                        .is_ok_and(|mut config| config.failed.remove(&id).is_some());
                    if retry {
                        let _ = sync_visible(&app_nav);
                    }
                    let url = payload.url().to_string();
                    let title = title_for(&url);
                    let _ = app_nav.emit_shell("tab-load-state", (id, true));
                    if state::set_url(&app_nav, id, url, title).is_ok() {
                        state::emit_snapshot(&app_nav);
                    }
                }
                PageLoadEvent::Finished => {
                    styles.apply(&webview, payload.url(), private);
                    hidden.apply(&webview, id, payload.url());
                    #[cfg(windows)]
                    apply_theme(&webview, payload.url(), true);
                    #[cfg(not(windows))]
                    if !restored.swap(false, std::sync::atomic::Ordering::Relaxed) {
                        super::recent::record(&app_nav, id, payload.url());
                    }
                    super::runtime_profile::scope(&app_nav)
                        .blocker
                        .clone()
                        .hide_banners(&webview, payload.url());
                    let _ = apply_preferences(&webview, PreferenceTarget::Document);
                    let _ = app_nav.emit_shell("tab-load-state", (id, false));
                }
            }
        })
        .on_document_title_changed(move |_webview, title| {
            if super::media::retained(&app_title, id) {
                return;
            }
            if title.is_empty() || title == "about:blank" {
                return;
            }
            if state::set_title(&app_title, id, title).is_ok() {
                state::emit_snapshot(&app_title);
            }
        })
        .on_download(move |view, event| {
            !super::media::retained(&download_owner, id)
                && (private || super::downloads::event(&downloads, view, event))
        });
    #[cfg(not(windows))]
    let builder = builder.on_new_window(move |url, _features| {
        if super::media::retained(&app_new_tab, id) {
            return NewWindowResponse::Deny;
        }
        if private {
            let _ = app_new_tab.emit_shell("private-link", url.as_str());
            return NewWindowResponse::Deny;
        }
        let _ = app_new_tab.emit_shell(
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
    };
    #[cfg(not(windows))]
    let builder = builder
        .initialization_script_for_all_frames(super::sleep::TRACK_INPUT)
        .initialization_script(&script);
    #[cfg(windows)]
    let builder = builder.initialization_script_for_all_frames(&script);
    #[cfg(windows)]
    // The selection path focuses the active pane after layout. Moving focus
    // to a blank controller here can also steal it from the other split pane.
    let builder = builder
        .focused(activate)
        .scroll_bar_style(tauri::webview::ScrollBarStyle::FluentOverlay)
        .additional_browser_args(super::WEBVIEW_ARGS);
    // The profile identifier and incognito policy are controller settings.
    // Reuse only the environment, never a page or its controller.
    #[cfg(windows)]
    let builder = match environment {
        Some(environment) => builder.with_environment(environment),
        None => builder,
    };
    let (x, y, width, height) = content_bounds(&window)?;
    scope.hidden.connect(id, channel, private);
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
                let gesture = super::popups::Gesture::default();
                if let Err(error) =
                    super::popups::watch_frames(&core, gesture.clone(), frame_signal)
                {
                    eprintln!("Embedded popup input unavailable: {error}");
                }
                if let Err(error) =
                    super::popups::attach(&core, &app_keys, id, private, gesture.clone())
                {
                    eprintln!("Popup handling unavailable: {error}");
                }
                // Keep the destination inside the page surface, including in split view.
                let _ = core
                    .Settings()
                    .and_then(|settings| settings.SetIsStatusBarEnabled(true));
                if !private {
                    let _ = super::downloads::watch(&core, &app_keys);
                }
                if let Err(e) =
                    super::peek::page_menu(&core, view.environment(), &app_keys, id, private)
                {
                    eprintln!("Page menu unavailable: {e}");
                }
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
                                    super::sleep::residency::track_frame(&reporter, id, &sender);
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
                            } else if let Some(reason) = navigation_failure(status) {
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
                                record_failure(&reporter, id, reason);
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
                if let Err(e) = page_events::attach(&core, app_keys, id, token, gesture) {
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
        #[cfg(windows)]
        apply_theme(&webview, &parsed, false);
        #[cfg(windows)]
        apply_preferences(&webview, PreferenceTarget::Controller)?;
        #[cfg(not(windows))]
        apply_preferences(&webview, PreferenceTarget::Document)?;
        #[cfg(windows)]
        webview.navigate(parsed).map_err(|e| e.to_string())?;
        // Restores run inside sync_visible. Let that pass finish both panes
        // before updating visibility, bounds and window regions once.
        if activate {
            sync_visible(app)?;
        }
        #[cfg(windows)]
        super::sleep::residency::trim_overflow(app)?;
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
    focus_active(app, id)
}

pub(super) fn focus_active(app: &AppHandle, id: u32) -> Result<(), String> {
    if state::active_id(app) != Some(id) {
        return Ok(());
    }
    let blocked = state::tab_url(app, id)?
        .and_then(|url| tauri::Url::parse(&url).ok())
        .is_some_and(|url| super::focus::blocked(app, &url));
    if let Some(webview) = app.get_webview(&tab_label(id)).filter(|_| !blocked) {
        webview.set_focus().map_err(|e| e.to_string())?;
    } else if let Some(main) = app.get_webview("main") {
        main.set_focus().map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn set_page_visible(view: &tauri::Webview, visible: bool) -> Result<(), String> {
    #[cfg(windows)]
    {
        let page = view.clone();
        view.with_webview(move |native| {
            let mut current = Default::default();
            if unsafe { native.controller().IsVisible(&mut current) }.is_ok()
                && current.as_bool() == visible
            {
                return;
            }
            let result = if visible { page.show() } else { page.hide() };
            if let Err(error) = result {
                eprintln!("Updating tab visibility: {error}");
            }
        })
        .map_err(|e| e.to_string())
    }
    #[cfg(not(windows))]
    {
        (if visible { view.show() } else { view.hide() }).map_err(|e| e.to_string())
    }
}

pub fn sync_visible(app: &AppHandle) -> Result<(), String> {
    let state = state::visibility_snapshot(app)?;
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
        if let Err(error) = restore_page(app, tab.id, tab.url) {
            super::sleep::mark(app, tab.id);
            mark_failed(app, tab.id);
            eprintln!("Failed to wake tab {}: {error}", tab.id);
        }
    }
    #[cfg(windows)]
    if super::layout::minimized(app) {
        return hide_all(app);
    }
    // Restoring a sleeping view may take long enough for another selection.
    // Do not reveal the old view or resize it over the new space.
    if state::active_id(app) != Some(state.active_id) {
        return Ok(());
    }
    // Fit the selected panes before showing their native child windows.
    if let Some(window) = app.get_window("main") {
        apply_browser_bounds(
            &window,
            &state::PageLayout {
                active_id: state.active_id,
                split: state.split,
            },
        )?;
    }
    let failed = failed_pages(app)?;
    let preview = super::search::open(app) || app.get_webview("peek").is_some();
    let mut views = app.webviews();
    // Queue the selected pane first. A warm switch should not wait for
    // visibility checks on every background controller in hash-map order.
    for id in visible {
        if player != Some(id) {
            if let Some(view) = views.remove(&tab_label(id)) {
                set_page_visible(&view, !preview && !failed.contains_key(&id))?;
            }
        }
    }
    for (label, view) in views {
        if let Some(id) = label
            .strip_prefix("tab-")
            .and_then(|value| value.parse::<u32>().ok())
        {
            if player != Some(id) {
                set_page_visible(&view, false)?;
            }
        }
    }
    Ok(())
}

pub fn close_webview(app: &AppHandle, id: u32) -> Result<(), String> {
    super::runtime_profile::scope(app).hidden.disconnect(id);
    super::video::restore(app, id)?;
    {
        let prefs = app.state::<PagePreferences>();
        let mut config = prefs.0.lock().map_err(|e| e.to_string())?;
        #[cfg(windows)]
        config.themes.remove(&tab_label(id));
        config.overrides.remove(&tab_label(id));
        config.navigation.remove(&id);
        config.failed.remove(&id);
    }
    if let Some(webview) = app.get_webview(&tab_label(id)) {
        webview.close().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[cfg(windows)]
pub(super) fn set_glass(app: &AppHandle, enabled: bool) {
    if let Ok(mut config) = app.state::<PagePreferences>().0.lock() {
        config.glass = enabled;
    }
}

pub fn hide_all(app: &AppHandle) -> Result<(), String> {
    for (webview_label, webview) in app.webviews() {
        if webview_label.starts_with("tab-")
            && super::video::current(app).is_none_or(|id| tab_label(id) != webview_label)
        {
            set_page_visible(&webview, false)?;
        }
    }
    Ok(())
}

pub fn reload(app: &AppHandle, id: u32, hard: bool) -> Result<(), String> {
    if failed_pages(app)?.contains_key(&id) {
        if let Some(tab) = state::snapshot(app)?.tabs.into_iter().find(|t| t.id == id) {
            return load_page(app, id, tab.url);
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
        let _ = app.emit_shell("tab-load-state", (id, false));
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
        return load_page(app, id, url);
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
