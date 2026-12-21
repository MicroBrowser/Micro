use tauri::{
    AppHandle, Emitter, LogicalPosition, Manager,
    menu::{CheckMenuItemBuilder, ContextMenu, MenuBuilder, MenuItemBuilder, SubmenuBuilder},
};

use super::{BrowserState, SplitOrientation, state, url::title_for, webviews};

pub(super) fn internal(url: &str) -> Option<&'static str> {
    match url.trim_end_matches('/') {
        "micro://settings" => Some("Settings"),
        "micro://time" => Some("Time"),
        "micro://notes" => Some("Notes"),
        "micro://tasks" => Some("Tasks"),
        "micro://downloads" => Some("Downloads"),
        "micro://history" => Some("History"),
        "micro://bookmarks" => Some("Bookmarks"),
        _ => None,
    }
}

fn open_internal(app: &AppHandle, url: &str, title: &str) -> Result<BrowserState, String> {
    let current = state::snapshot(app)?;
    if matches!(url, "micro://tasks" | "micro://notes")
        && current.tabs.iter().any(|tab| tab.private)
    {
        return Err(format!("{title} are unavailable in private browsing."));
    }
    let space = current
        .tabs
        .iter()
        .find(|t| t.id == current.active_id)
        .map(|t| t.space);
    let existing = current
        .tabs
        .into_iter()
        .find(|tab| tab.url == url && Some(tab.space) == space);
    let id = match existing {
        Some(tab) => tab.id,
        None => state::add_tab(app, title.into(), url.into())?,
    };
    activate(app, id)
}

fn finish(app: &AppHandle) -> Result<BrowserState, String> {
    let state = state::snapshot(app)?;
    state::emit(app, &state);
    Ok(state)
}

pub fn switch_session(app: &AppHandle, close: bool) -> Result<BrowserState, String> {
    if !cfg!(windows) {
        return Err("Private browsing requires Windows".into());
    }
    if let Some(id) = super::video::current(app) {
        super::video::restore(app, id)?;
    }
    let closed = state::switch_session(app, close)?;
    if close {
        super::media::forget_private(app);
    }
    for id in closed {
        webviews::close_webview(app, id)?;
    }
    activate(app, state::active_id(app).ok_or("Missing session")?)
}

pub fn private_tab(
    app: &AppHandle,
    url: Option<String>,
    dark: bool,
) -> Result<BrowserState, String> {
    if !cfg!(windows) {
        return Err("Private tabs require Windows".into());
    }
    if let Some(href) = &url {
        let parsed = tauri::Url::parse(href).map_err(|_| "Invalid URL")?;
        if !matches!(parsed.scheme(), "http" | "https") {
            return Err("Expected web address".into());
        }
    }
    let current = state::snapshot(app)?;
    let id = if current.tabs.iter().any(|t| !t.private) {
        let first = current.private_count == 0;
        let switched = switch_session(app, false)?;
        if first {
            switched.active_id
        } else {
            state::add_tab(app, "New Tab".into(), String::new())?
        }
    } else {
        state::add_tab(app, "New Tab".into(), String::new())?
    };
    if let Some(href) = url {
        return navigate(app, id, href, dark);
    }
    webviews::activate(app, id)?;
    finish(app)
}

pub fn create(app: &AppHandle) -> Result<BrowserState, String> {
    let id = state::add_tab(app, "New Tab".to_string(), String::new())?;
    webviews::activate(app, id)?;
    finish(app)
}

pub fn navigate(app: &AppHandle, id: u32, url: String, dark: bool) -> Result<BrowserState, String> {
    if let Some(title) = internal(&url) {
        return open_internal(app, url.trim_end_matches('/'), title);
    }
    let parsed = tauri::Url::parse(&url).map_err(|_| "Invalid address")?;
    if parsed.scheme() == "micro" {
        return Err("Unknown browser page".into());
    }
    if super::focus::blocked(app, &parsed) {
        return Err(super::focus::BLOCKED.into());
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
    if let Some(title) = internal(&url) {
        return open_internal(app, url.trim_end_matches('/'), title);
    }
    if !new_tab {
        let id = state::active_id(app).ok_or_else(|| "no active tab".to_string())?;
        return navigate(app, id, url, dark);
    }

    let parsed = tauri::Url::parse(&url).map_err(|_| "Invalid address")?;
    if parsed.scheme() == "micro" {
        return Err("Unknown browser page".into());
    }
    if super::focus::blocked(app, &parsed) {
        return Err(super::focus::BLOCKED.into());
    }
    let title = title_for(&url);
    let id = state::add_tab(app, title, url.clone())?;
    webviews::load_page(app, id, url, dark)?;
    finish(app)
}

pub fn reopen(app: &AppHandle) -> Result<BrowserState, String> {
    match state::reopen_tab(app)? {
        Some(id) => activate(app, id),
        None => state::snapshot(app),
    }
}

pub fn close(app: &AppHandle, id: u32) -> Result<BrowserState, String> {
    let current = state::snapshot(app)?;
    if current.can_return && current.tabs.len() == 1 && current.active_id == id {
        return switch_session(app, true);
    }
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

pub fn show_split_menu(
    app: &AppHandle,
    x: f64,
    y: f64,
    selected_ids: Vec<u32>,
    target_id: u32,
    vertical: bool,
    bookmarked: bool,
    visible: bool,
) -> Result<(), String> {
    use tauri::menu::IsMenuItem;
    let menu_state = app.state::<TabMenu>();
    let mut handles = menu_state.0.lock().map_err(|e| e.to_string())?;
    handles.clear();
    let current = state::snapshot(app)?;
    let space = current
        .tabs
        .iter()
        .find(|t| t.id == current.active_id)
        .ok_or("Missing tab")?
        .space;
    let selected_ids: Vec<u32> = current
        .tabs
        .iter()
        .filter(|tab| tab.space == space && selected_ids.contains(&tab.id))
        .map(|tab| tab.id)
        .collect();
    let targets: Vec<_> = current
        .tabs
        .iter()
        .filter(|t| selected_ids.contains(&t.id))
        .cloned()
        .collect();
    let selected = selected_ids.clone();
    let menu_app = app.clone();
    let group = MenuItemBuilder::with_id("group", "Add tabs to group…")
        .handler(move |_, _| {
            let _ = menu_app.emit("organizer", ("group", &selected));
        })
        .build(app)
        .map_err(|e| e.to_string())?;
    handles.push(group.kind());
    let ids = selected_ids.clone();
    let pinned = current
        .tabs
        .iter()
        .filter(|t| ids.contains(&t.id))
        .any(|t| !t.pinned);
    let label = match (pinned, ids.len() == 1) {
        (true, true) => "Pin tab",
        (false, true) => "Unpin tab",
        (true, false) => "Pin tabs",
        _ => "Unpin tabs",
    };
    let owner = app.clone();
    let pin = MenuItemBuilder::with_id("pin-tabs", label)
        .enabled(!ids.is_empty())
        .handler(move |_, _| {
            let _ = state::organize(
                &owner,
                state::Organization::Pin {
                    ids: ids.clone(),
                    pinned,
                },
            );
        })
        .build(app)
        .map_err(|e| e.to_string())?;
    handles.push(pin.kind());
    let mut submenu = SubmenuBuilder::new(app, "Arrange split view");

    if current.split.is_none() {
        let can_split = selected_ids.len() == 2
            && current
                .tabs
                .iter()
                .filter(|t| selected_ids.contains(&t.id))
                .map(|t| (t.group, t.pinned))
                .collect::<std::collections::HashSet<_>>()
                .len()
                == 1
            && !current
                .tabs
                .iter()
                .any(|tab| internal(&tab.url).is_some() && selected_ids.contains(&tab.id));
        let app_split = app.clone();
        let split_item = MenuItemBuilder::with_id("split-selected-tabs", "Add tabs to split view")
            .enabled(can_split)
            .handler(move |_, _| {
                if can_split {
                    let app = app_split.clone();
                    let (first, second) = (selected_ids[0], selected_ids[1]);
                    tauri::async_runtime::spawn(async move {
                        let _ = split(&app, first, second);
                    });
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
    let in_private = current.tabs.iter().any(|t| t.private);
    let owner = app.clone();
    let ids = targets.iter().map(|t| t.id).collect::<Vec<_>>();
    let mute = !targets.iter().all(|t| t.muted);
    let label = match (mute, ids.len() > 1) {
        (true, false) => "Mute tab",
        (true, true) => "Mute tabs",
        (false, false) => "Unmute tab",
        (false, true) => "Unmute tabs",
    };
    let audio = MenuItemBuilder::new(label)
        .handler(move |_, _| {
            let _ = super::media::mute(&owner, ids.clone(), mute);
        })
        .build(app)
        .map_err(|e| e.to_string())?;
    handles.push(audio.kind());
    let mut builder = MenuBuilder::new(app)
        .item(&submenu)
        .item(&audio)
        .item(&pin)
        .item(&group)
        .separator();
    if let [tab] = targets.as_slice() {
        let owner = app.clone();
        let id = tab.id;
        let duplicate = MenuItemBuilder::new("Duplicate tab")
            .enabled(state::duplicable_url(&tab.url))
            .handler(move |_, _| {
                let owner = owner.clone();
                tauri::async_runtime::spawn(async move {
                    match state::duplicate_tab(&owner, id)
                        .and_then(|id| id.map(|id| activate(&owner, id)).transpose())
                    {
                        Ok(_) => {}
                        Err(error) => eprintln!("duplicate tab: {error}"),
                    }
                });
            })
            .build(app)
            .map_err(|e| e.to_string())?;
        handles.push(duplicate.kind());
        builder = builder.item(&duplicate).separator();
    }
    if targets.len() > 1 {
        let count = targets.len();
        let ids: Vec<_> = targets.iter().map(|t| t.id).collect();
        let pages: Vec<_> = targets
            .into_iter()
            .filter(|t| t.url.starts_with("https://") || t.url.starts_with("http://"))
            .collect();
        let owner = app.clone();
        let save =
            MenuItemBuilder::with_id("save-selection", format!("Bookmark {} tabs", pages.len()))
                .enabled(!pages.is_empty())
                .handler(move |_, _| {
                    let _ = owner.emit("bookmark-selection", &pages);
                })
                .build(app)
                .map_err(|e| e.to_string())?;
        let owner = app.clone();
        let close = MenuItemBuilder::with_id("close-selection", format!("Close {count} tabs"))
            .handler(move |_, _| {
                let _ =
                    state::organize(&owner, state::Organization::CloseTabs { ids: ids.clone() });
            })
            .build(app)
            .map_err(|e| e.to_string())?;
        handles.extend([save.kind(), close.kind()]);
        if !in_private {
            builder = builder.item(&save);
        }
        builder = builder.item(&close).separator();
    }
    let mut saved = SubmenuBuilder::new(app, "Bookmarks and lists");
    if let Some(tab) = current.tabs.iter().find(|t| t.id == target_id) {
        let target = tab.clone();
        let bookmark_app = app.clone();
        let bookmark = MenuItemBuilder::with_id("bookmark-tab", "Bookmark this tab")
            .enabled(
                !bookmarked && (tab.url.starts_with("https://") || tab.url.starts_with("http://")),
            )
            .handler(move |_, _| {
                let _ = bookmark_app.emit("bookmark-tab", &target);
            })
            .build(app)
            .map_err(|e| e.to_string())?;
        handles.push(bookmark.kind());
        saved = saved.item(&bookmark);
    }
    for (action, label) in [
        ("bookmarkAll", "Bookmark all tabs"),
        ("bookmarks", "Open bookmarks manager"),
    ] {
        let owner = app.clone();
        let item = MenuItemBuilder::with_id(action, label)
            .handler(move |_, _| {
                let _ = owner.emit("browser-shortcut", action);
            })
            .build(app)
            .map_err(|e| e.to_string())?;
        saved = saved.item(&item);
        handles.push(item.kind());
    }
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
    }
    if !in_private {
        builder = builder.item(&saved.build().map_err(|e| e.to_string())?);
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

pub fn restore(app: &AppHandle) -> Result<(), String> {
    let tabs = state::tabs(app)?;
    let active_id = state::active_id(app).ok_or_else(|| "no active tab".to_string())?;

    // Restore the active page and its split partner on demand in sync_visible.
    for tab in tabs {
        if tab.url.starts_with("https://") || tab.url.starts_with("http://") {
            super::sleep::mark(app, tab.id);
        }
    }
    webviews::activate(app, active_id)
}
