use tauri::webview::{NewWindowResponse, PageLoadEvent};
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, webview::WebviewBuilder};

use super::constants::INTERNAL_HOST;
use super::layout::{apply_browser_bounds, content_bounds, tab_label, webview_background};
use super::payloads::OpenTabPayload;
use super::state;
use super::url::title_for;

#[derive(Default)]
pub struct PagePreferences(std::sync::Mutex<(String, u32)>);

fn apply_preferences(page: &tauri::Webview) -> Result<(), String> {
    let (bindings, zoom) = page
        .state::<PagePreferences>()
        .0
        .lock()
        .map_err(|e| e.to_string())?
        .clone();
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
    *app.state::<PagePreferences>()
        .0
        .lock()
        .map_err(|e| e.to_string())? = (json, zoom.clamp(75, 200));
    for (label, page) in app.webviews() {
        if label.starts_with("tab-") {
            apply_preferences(&page)?;
        }
    }
    Ok(())
}

const KEY_SCRIPT: &str = r#"
window.addEventListener("keydown", function(event) {
  if (!event.isTrusted || event.isComposing || event.getModifierState("AltGraph")) return;
  const key = event.key.length === 1 ? event.key.toUpperCase() : event.key;
  const chord = [event.ctrlKey || event.metaKey ? "Ctrl" : "", event.altKey ? "Alt" : "",
    event.shiftKey ? "Shift" : "", key].filter(Boolean).join("+");
  const bindings = window.__microBindings || {};
  let action = bindings[chord];
  if (!action && chord === "Ctrl+N") action = "newTab";
  if (chord === "/" && !event.target.isContentEditable && !event.target.closest?.("input,textarea,select")) action = "address";
  if (!action) return;
  event.preventDefault();
  event.stopPropagation();
  window.location.href = "https://micro.internal/__TOKEN__/" + encodeURIComponent(action);
}, true);
"#;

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

    let app_nav = app.clone();
    let app_keys = app.clone();
    let app_title = app.clone();
    let app_new_tab = app.clone();
    let app_focus = app.clone();

    // Only accept shortcut navigations issued by this view's injected listener.
    let key_path = format!("/{}/", uuid::Uuid::new_v4());
    let script = KEY_SCRIPT.replace("/__TOKEN__/", &key_path);
    let storage_path = format!("{key_path}storage");
    let builder = WebviewBuilder::new(&label, WebviewUrl::External(parsed))
        .initialization_script(super::sleep::TRACK_INPUT)
        .initialization_script(&script)
        .initialization_script(&format!(r#"
          window.addEventListener('load', async () => {{
            try {{
              if (localStorage.length || (await navigator.storage.estimate()).usage > 0)
                location.href = 'https://micro.internal{storage_path}';
            }} catch {{}}
          }}, {{ once: true }});
        "#))
        .initialization_script(&format!(r#"window.addEventListener("pointerdown",function(){{window.location.href="https://micro.internal/activate/{id}"}},true);"#))
        .background_color(background)
        .on_navigation(move |url| {
            if url.host_str() == Some(INTERNAL_HOST) {
                match url.path() {
                    path if path == storage_path => super::profile::record(&app_keys,id),
                    path if path.starts_with(&key_path) => {
                        if state::active_id(&app_keys) == Some(id) {
                            let action = &path[key_path.len()..];
                            if matches!(action, "address" | "find" | "newTab") {
                                if let Some(main) = app_keys.get_webview("main") { let _ = main.set_focus(); }
                            }
                            let _ = app_keys.emit("browser-shortcut", action);
                        }
                    }
                    path if path.starts_with("/activate/") => {
                        if let Ok(focused_id) = path.trim_start_matches("/activate/").parse::<u32>() {
                            if focused_id != id || state::active_id(&app_focus) == Some(id) {
                                return false;
                            }
                            let _ = state::activate_tab(&app_focus, focused_id);
                            if let Ok(snapshot) = state::snapshot(&app_focus) {
                                let _ = app_focus.emit("browser-state", snapshot);
                            }
                        }
                    }
                    _ => {}
                }
                false
            } else {
                true
            }
        })
        .on_page_load(move |webview, payload| {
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
                    let _ = apply_preferences(&webview);
                    let _ = app_nav.emit("tab-load-state", (id, false));
                }
            }
        })
        .on_document_title_changed(move |_webview, title| {
            if title.is_empty() {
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

pub fn reload(app: &AppHandle, id: u32) -> Result<(), String> {
    if let Some(webview) = app.get_webview(&tab_label(id)) {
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
