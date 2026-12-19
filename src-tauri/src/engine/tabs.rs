use tauri::{AppHandle, Manager};

use super::{BrowserState, state, url::title_for, webviews};

pub fn hide_other_tabs(app: &AppHandle, active: Option<u32>) {
    for (webview_label, webview) in app.webviews() {
        if let Some(rest) = webview_label.strip_prefix("tab-") {
            if let Ok(tab_id) = rest.parse::<u32>() {
                if Some(tab_id) == active {
                    let _ = webview.show();
                } else {
                    let _ = webview.hide();
                }
            }
        }
    }
}

fn finish(app: &AppHandle) -> Result<BrowserState, String> {
    let state = state::snapshot(app)?;
    state::emit(app, &state);
    Ok(state)
}

pub fn create(app: &AppHandle) -> Result<BrowserState, String> {
    let id = state::add_tab(app, "New Tab".to_string(), String::new())?;
    webviews::activate(app, id)?;
    finish(app)
}

pub fn navigate(app: &AppHandle, id: u32, url: String, dark: bool) -> Result<BrowserState, String> {
    let title = title_for(&url);
    state::set_url(app, id, url.clone(), title)?;
    webviews::load_page(app, id, url, dark)?;
    finish(app)
}

pub fn open_url(
    app: &AppHandle,
    url: String,
    dark: bool,
    new_tab: bool,
) -> Result<BrowserState, String> {
    if !new_tab {
        let id = state::active_id(app).ok_or_else(|| "no active tab".to_string())?;
        return navigate(app, id, url, dark);
    }

    let title = title_for(&url);
    let id = state::add_tab(app, title, url.clone())?;
    webviews::load_page(app, id, url, dark)?;
    finish(app)
}

pub fn close(app: &AppHandle, id: u32) -> Result<BrowserState, String> {
    let was_active = state::active_id(app) == Some(id);
    state::close_tab(app, id)?;
    webviews::close_webview(app, id)?;

    let state = state::snapshot(app)?;
    if was_active {
        webviews::activate(app, state.active_id)?;
    }

    state::emit(app, &state);
    Ok(state)
}

pub fn activate(app: &AppHandle, id: u32) -> Result<BrowserState, String> {
    state::activate_tab(app, id)?;
    webviews::activate(app, id)?;
    finish(app)
}

pub fn reorder(app: &AppHandle, source_id: u32, target_id: u32) -> Result<BrowserState, String> {
    state::reorder_tab(app, source_id, target_id)?;
    finish(app)
}

pub fn active_id(app: &AppHandle) -> Option<u32> {
    state::active_id(app)
}

pub fn restore(app: &AppHandle) -> Result<(), String> {
    let tabs = state::tabs(app)?;
    let active_id = state::active_id(app).ok_or_else(|| "no active tab".to_string())?;

    for tab in tabs {
        if !tab.url.is_empty() {
            if let Err(error) = webviews::load_page(app, tab.id, tab.url, false) {
                eprintln!("restore tab {}: {error}", tab.id);
            }
        }
    }

    webviews::activate(app, active_id)
}
