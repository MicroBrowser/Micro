use tauri::{AppHandle, Manager};

use super::{BrowserState, state, url::title_for, webviews};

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
    state::close_tab(app, id)?;
    webviews::close_webview(app, id)?;

    let state = state::snapshot(app)?;
    webviews::sync_visible(app)?;
    if app
        .get_webview(&super::layout::tab_label(state.active_id))
        .is_some()
    {
        webviews::activate(app, state.active_id)?;
    }

    state::emit(app, &state);
    Ok(state)
}

pub fn split(app: &AppHandle, first_id: u32, second_id: u32) -> Result<BrowserState, String> {
    if !state::split_tabs(app, first_id, second_id)? {
        return Err("split requires two different open tabs".into());
    }
    webviews::sync_visible(app)?;
    webviews::activate(app, second_id)?;
    finish(app)
}

pub fn unsplit(app: &AppHandle) -> Result<BrowserState, String> {
    state::unsplit_tabs(app)?;
    webviews::sync_visible(app)?;
    finish(app)
}

pub fn reverse_split(app: &AppHandle) -> Result<BrowserState, String> {
    if !state::reverse_split(app)? {
        return Err("no split view to reverse".into());
    }
    webviews::sync_visible(app)?;
    if let Some(id) = state::active_id(app) {
        webviews::activate(app, id)?;
    }
    finish(app)
}

pub fn set_split_orientation(
    app: &AppHandle,
    orientation: state::SplitOrientation,
) -> Result<BrowserState, String> {
    if !state::set_split_orientation(app, orientation)? {
        return Err("no split view to arrange".into());
    }
    webviews::sync_visible(app)?;
    finish(app)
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

pub fn restore(app: &AppHandle) -> Result<(), String> {
    let tabs = state::tabs(app)?;
    let active_id = state::active_id(app).ok_or_else(|| "no active tab".to_string())?;

    for tab in tabs {
        if !tab.url.is_empty() {
            if let Err(error) = webviews::restore_page(app, tab.id, tab.url, false) {
                eprintln!("restore tab {}: {error}", tab.id);
            }
        }
    }

    webviews::sync_visible(app)?;
    webviews::activate(app, active_id)
}
