use tauri::{
    AppHandle, Emitter, LogicalPosition, Manager,
    menu::{CheckMenuItemBuilder, ContextMenu, MenuBuilder, MenuItemBuilder, SubmenuBuilder},
};

use super::{BrowserState, SplitOrientation, state, url::title_for, webviews};

const SETTINGS: &str = "micro://settings";

fn open_settings(app: &AppHandle) -> Result<BrowserState, String> {
    let current = state::snapshot(app)?;
    let space = current
        .tabs
        .iter()
        .find(|t| t.id == current.active_id)
        .map(|t| t.space);
    let existing = current
        .tabs
        .into_iter()
        .find(|tab| tab.url == SETTINGS && Some(tab.space) == space);
    let id = match existing {
        Some(tab) => tab.id,
        None => state::add_tab(app, "Settings".into(), SETTINGS.into())?,
    };
    activate(app, id)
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
    if url.trim_end_matches('/') == SETTINGS {
        return open_settings(app);
    }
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
    if url.trim_end_matches('/') == SETTINGS {
        return open_settings(app);
    }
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

// Tauri unregisters item handlers when their last Rust handle is dropped.
// Keep just the current popup's handles until the next menu is requested.
#[derive(Default)]
pub struct TabMenu(std::sync::Mutex<Vec<tauri::menu::MenuItemKind<tauri::Wry>>>);

#[derive(serde::Deserialize)]
pub struct Bookmark {
    title: String,
    url: String,
}

pub fn show_split_menu(
    app: &AppHandle,
    x: f64,
    y: f64,
    selected_ids: Vec<u32>,
    target_id: u32,
    vertical: bool,
    bookmarked: bool,
    visible: bool,
    bookmarks: Vec<Bookmark>,
) -> Result<(), String> {
    use tauri::menu::IsMenuItem;
    let menu_state = app.state::<TabMenu>();
    let mut handles = menu_state.0.lock().map_err(|e| e.to_string())?;
    handles.clear();
    let current = state::snapshot(app)?;
    let selected_ids: Vec<u32> = current
        .tabs
        .iter()
        .filter(|tab| selected_ids.contains(&tab.id))
        .map(|tab| tab.id)
        .collect();
    let selected = selected_ids.clone();
    let menu_app = app.clone();
    let group = MenuItemBuilder::with_id("group", "Add tabs to group…")
        .handler(move |_, _| {
            let _ = menu_app.emit("organizer", ("group", &selected));
        })
        .build(app)
        .map_err(|e| e.to_string())?;
    let selected = selected_ids.clone();
    let menu_app = app.clone();
    let space = MenuItemBuilder::with_id("move-space", "Move tabs to space…")
        .handler(move |_, _| {
            let _ = menu_app.emit("organizer", ("move", &selected));
        })
        .build(app)
        .map_err(|e| e.to_string())?;
    handles.extend([group.kind(), space.kind()]);
    let mut submenu = SubmenuBuilder::new(app, "Arrange split view");

    if current.split.is_none() {
        let can_split = selected_ids.len() == 2
            && current
                .tabs
                .iter()
                .filter(|t| selected_ids.contains(&t.id))
                .map(|t| t.group)
                .collect::<std::collections::HashSet<_>>()
                .len()
                == 1
            && !current
                .tabs
                .iter()
                .any(|tab| tab.url == SETTINGS && selected_ids.contains(&tab.id));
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
        handles.push(split_item.kind());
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
        handles.extend([
            unsplit_item.kind(),
            close_first_item.kind(),
            close_second_item.kind(),
            orientation_item.kind(),
            reverse_item.kind(),
        ]);
        submenu = submenu
            .item(&unsplit_item)
            .item(&close_first_item)
            .item(&close_second_item)
            .separator()
            .item(&orientation_item)
            .item(&reverse_item);
    }

    let submenu = submenu.build().map_err(|e| e.to_string())?;
    let toggle_app = app.clone();
    let layout = CheckMenuItemBuilder::with_id("vertical-tabs", "Use vertical tabs")
        .checked(vertical)
        .handler(move |_, _| {
            let _ = toggle_app.emit("vertical-tabs", !vertical);
        })
        .build(app)
        .map_err(|e| e.to_string())?;
    let mut builder = MenuBuilder::new(app)
        .item(&submenu)
        .item(&group)
        .item(&space)
        .separator();
    if let Some(tab) = current.tabs.iter().find(|t| {
        t.id == target_id && (t.url.starts_with("https://") || t.url.starts_with("http://"))
    }) {
        let target = tab.clone();
        let bookmark_app = app.clone();
        let label = if bookmarked {
            "Remove bookmark"
        } else {
            "Bookmark tab"
        };
        let bookmark = MenuItemBuilder::with_id("bookmark-tab", label)
            .handler(move |_, _| {
                let _ = bookmark_app.emit("bookmark-tab", &target);
            })
            .build(app)
            .map_err(|e| e.to_string())?;
        handles.push(bookmark.kind());
        builder = builder.item(&bookmark);
    }
    let mut saved = SubmenuBuilder::new(
        app,
        if vertical && bookmarks.len() > 5 {
            "More bookmarks"
        } else {
            "Bookmarks"
        },
    );
    if !vertical {
        let bar_app = app.clone();
        let toggle = CheckMenuItemBuilder::with_id("bookmark-bar", "Show bookmarks bar")
            .checked(visible)
            .handler(move |_, _| {
                let _ = bar_app.emit("bookmark-bar", (false, !visible));
            })
            .build(app)
            .map_err(|e| e.to_string())?;
        saved = saved.item(&toggle);
        handles.push(toggle.kind());
        if !bookmarks.is_empty() {
            saved = saved.separator();
        }
    } else if bookmarks.is_empty() {
        let empty = MenuItemBuilder::with_id("empty-bookmarks", "No bookmarks yet")
            .enabled(false)
            .build(app)
            .map_err(|e| e.to_string())?;
        saved = saved.item(&empty);
        handles.push(empty.kind());
    }
    // Show the latest saves directly in the vertical tab menu. Keep long
    // collections reachable without pushing the tab commands off screen.
    let inline = if vertical { bookmarks.len().min(5) } else { 0 };
    let overflow = bookmarks.len() > inline;
    if inline > 0 {
        let heading = MenuItemBuilder::with_id("bookmark-heading", "Bookmarks")
            .enabled(false)
            .build(app)
            .map_err(|e| e.to_string())?;
        handles.push(heading.kind());
        builder = builder.separator().item(&heading);
    }
    for (i, bookmark) in bookmarks.into_iter().rev().enumerate() {
        let target = app.clone();
        let label = bookmark
            .title
            .chars()
            .take(60)
            .collect::<String>()
            .replace('&', "&&");
        let item = MenuItemBuilder::with_id(format!("saved-{i}"), label)
            .handler(move |_, _| {
                let _ = target.emit("saved-page", &bookmark.url);
            })
            .build(app)
            .map_err(|e| e.to_string())?;
        if i < inline {
            builder = builder.item(&item);
        } else {
            saved = saved.item(&item);
        }
        handles.push(item.kind());
    }
    if inline == 0 || overflow {
        builder = builder.item(&saved.build().map_err(|e| e.to_string())?);
    }
    if inline > 0 {
        builder = builder.separator();
    }
    handles.push(layout.kind());
    drop(handles);
    let menu = builder.item(&layout).build().map_err(|e| e.to_string())?;
    let window = app
        .get_window("main")
        .ok_or_else(|| "main window not found".to_string())?;
    menu.popup_at(window, LogicalPosition::new(x, y))
        .map_err(|e| e.to_string())
}

pub fn activate(app: &AppHandle, id: u32) -> Result<BrowserState, String> {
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
        if !tab.url.is_empty() && tab.url != SETTINGS {
            if let Err(error) = webviews::restore_page(app, tab.id, tab.url, false) {
                eprintln!("restore tab {}: {error}", tab.id);
            }
        }
    }

    webviews::sync_visible(app)?;
    webviews::activate(app, active_id)
}
