use tauri::{
    AppHandle, LogicalPosition, Manager,
    menu::{ContextMenu, MenuBuilder, MenuItemBuilder, SubmenuBuilder},
};

use super::{BrowserState, SplitOrientation, state, url::title_for, webviews};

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

pub fn show_split_menu(
    app: &AppHandle,
    x: f64,
    y: f64,
    selected_ids: Vec<u32>,
) -> Result<(), String> {
    let current = state::snapshot(app)?;
    let selected_ids: Vec<u32> = current
        .tabs
        .iter()
        .filter(|tab| selected_ids.contains(&tab.id))
        .map(|tab| tab.id)
        .collect();
    let mut submenu = SubmenuBuilder::new(app, "Arrange split view");

    if current.split.is_none() {
        let can_split = selected_ids.len() == 2;
        let app_split = app.clone();
        let split_item = MenuItemBuilder::with_id("split-selected-tabs", "Add tabs to split view")
            .enabled(can_split)
            .handler(move |_, _| {
                if can_split {
                    let _ = split(&app_split, selected_ids[0], selected_ids[1]);
                }
            })
            .build(app)
            .map_err(|e| e.to_string())?;
        submenu = submenu.item(&split_item);
    } else if let Some(split_state) = current.split {
        let unsplit_app = app.clone();
        let unsplit_item = MenuItemBuilder::with_id("unsplit-tabs", "Unsplit tabs")
            .handler(move |_, _| {
                let _ = unsplit(&unsplit_app);
            })
            .build(app)
            .map_err(|e| e.to_string())?;
        let first_id = split_state.first_id;
        let first_label = if matches!(split_state.orientation, SplitOrientation::Stacked) {
            "Close top view"
        } else {
            "Close left view"
        };
        let close_first_app = app.clone();
        let close_first_item = MenuItemBuilder::with_id("close-first-pane", first_label)
            .handler(move |_, _| {
                let _ = close(&close_first_app, first_id);
            })
            .build(app)
            .map_err(|e| e.to_string())?;
        let second_id = split_state.second_id;
        let second_label = if matches!(split_state.orientation, SplitOrientation::Stacked) {
            "Close bottom view"
        } else {
            "Close right view"
        };
        let close_second_app = app.clone();
        let close_second_item = MenuItemBuilder::with_id("close-second-pane", second_label)
            .handler(move |_, _| {
                let _ = close(&close_second_app, second_id);
            })
            .build(app)
            .map_err(|e| e.to_string())?;
        let (orientation_label, next_orientation) =
            if matches!(split_state.orientation, SplitOrientation::Stacked) {
                ("Show side by side", SplitOrientation::SideBySide)
            } else {
                ("Show stacked", SplitOrientation::Stacked)
            };
        let orientation_app = app.clone();
        let orientation_item =
            MenuItemBuilder::with_id("toggle-split-orientation", orientation_label)
                .handler(move |_, _| {
                    let _ = set_split_orientation(&orientation_app, next_orientation);
                })
                .build(app)
                .map_err(|e| e.to_string())?;
        let reverse_app = app.clone();
        let reverse_item = MenuItemBuilder::with_id("swap-split-positions", "Swap tab positions")
            .handler(move |_, _| {
                let _ = reverse_split(&reverse_app);
            })
            .build(app)
            .map_err(|e| e.to_string())?;
        submenu = submenu
            .item(&unsplit_item)
            .item(&close_first_item)
            .item(&close_second_item)
            .separator()
            .item(&orientation_item)
            .item(&reverse_item);
    }

    let submenu = submenu.build().map_err(|e| e.to_string())?;
    let menu = MenuBuilder::new(app)
        .item(&submenu)
        .build()
        .map_err(|e| e.to_string())?;
    let window = app
        .get_window("main")
        .ok_or_else(|| "main window not found".to_string())?;
    menu.popup_at(window, LogicalPosition::new(x, y))
        .map_err(|e| e.to_string())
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
