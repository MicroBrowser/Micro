use super::ShellEmitter;
use tauri::{
    AppHandle, LogicalPosition, Manager,
    menu::{ContextMenu, MenuBuilder, MenuItemBuilder, SubmenuBuilder},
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
        let scope = super::runtime_profile::scope(app);
        scope.hidden.clear_private();
        scope.styles.clear_private();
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

pub fn navigate(
    app: &AppHandle,
    id: u32,
    url: String,
    _dark: bool,
) -> Result<BrowserState, String> {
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
    webviews::load_page(app, id, url)?;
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
    webviews::load_page(app, id, url)?;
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
    if current.active_id == id && current.tabs.len() == 1 && !webviews::confirm_close(app, false) {
        return Ok(current);
    }
    close_selected(app, id, current)
}

pub(crate) fn accept_close(
    app: &AppHandle,
    whole_window: bool,
    scope: u32,
    ids: Vec<u32>,
) -> Result<(), String> {
    let current = state::snapshot(app)?;
    if current.icon_scope != scope || current.tabs.iter().map(|t| t.id).ne(ids) {
        return Err("Open tabs changed. Please try again.".into());
    }
    if whole_window {
        app.get_window("main")
            .ok_or("Window unavailable")?
            .destroy()
            .map_err(|e| e.to_string())
    } else if current.tabs.len() == 1 {
        close_selected(app, current.active_id, current).map(|_| ())
    } else {
        Err("This is no longer the last tab.".into())
    }
}

fn close_selected(app: &AppHandle, id: u32, current: BrowserState) -> Result<BrowserState, String> {
    if current.can_return && current.tabs.len() == 1 && current.active_id == id {
        return switch_session(app, true);
    }
    let in_split = current
        .split
        .as_ref()
        .is_some_and(|split| split.first_id == id || split.second_id == id);
    let floating = super::video::current(app) == Some(id);
    state::close_tab(app, id)?;
    webviews::close_webview(app, id)?;
    super::sleep::forget_closed(app, id)?;

    // Closing a background page leaves the visible surfaces and keyboard focus alone.
    let active = state::active_id(app).ok_or("Missing session")?;
    if active != current.active_id {
        // close_tab already selected the replacement. Lay it out once, waking it if needed.
        super::video::restore(app, active)?;
        webviews::sync_visible(app)?;
        webviews::focus_active(app, active)?;
    } else if in_split || floating {
        webviews::sync_visible(app)?;
    }
    finish(app)
}

pub fn split(app: &AppHandle, first_id: u32, second_id: u32) -> Result<BrowserState, String> {
    if !state::split_tabs(app, first_id, second_id)? {
        return Err("split requires two different open tabs".into());
    }
    webviews::sync_visible(app)?;
    webviews::activate(app, second_id)?;
    finish(app)
}

pub fn add_split(
    app: &AppHandle,
    source: u32,
    target: state::SplitTarget,
) -> Result<BrowserState, String> {
    let id = state::add_split(app, source, target)?.ok_or("This split is no longer available.")?;
    activate(app, id)
}

pub fn fill_split(
    app: &AppHandle,
    blank_id: u32,
    partner_id: u32,
    id: u32,
) -> Result<BrowserState, String> {
    if !state::fill_split(app, blank_id, partner_id, id)? {
        return Err("That tab is no longer available for this split.".into());
    }
    webviews::close_webview(app, blank_id)?;
    activate(app, id)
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

pub fn resize_split(
    window: &tauri::Window,
    target: state::SplitView,
    commit: bool,
) -> Result<(), String> {
    let app = window.app_handle();
    let layout = state::resize_split(app, &target, commit)?;
    super::layout::apply_browser_bounds(window, &layout)?;
    if commit {
        finish(app)?;
    }
    Ok(())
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
            let _ = menu_app.emit_shell("organizer", ("group", &selected));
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
        (true, true) => "Pin Tab",
        (false, true) => "Unpin Tab",
        (true, false) => "Pin Tabs",
        _ => "Unpin Tabs",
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
    let target = targets
        .iter()
        .find(|t| t.id == target_id)
        .ok_or("Selection changed")?;
    let mut submenu = SubmenuBuilder::new(app, "Arrange Split View");
    let pair = current
        .split
        .as_ref()
        .filter(|p| p.first_id == target_id || p.second_id == target_id);
    if let Some(split_state) = pair {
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

    let in_private = current.tabs.iter().any(|t| t.private);
    let owner = app.clone();
    let ids = targets.iter().map(|t| t.id).collect::<Vec<_>>();
    let mute = !targets.iter().all(|t| t.muted);
    let label = match (mute, ids.len() > 1) {
        (true, false) => "Mute Tab",
        (true, true) => "Mute Tabs",
        (false, false) => "Unmute Tab",
        (false, true) => "Unmute Tabs",
    };
    let audio = MenuItemBuilder::new(label)
        .handler(move |_, _| {
            let _ = super::media::mute(&owner, ids.clone(), mute);
        })
        .build(app)
        .map_err(|e| e.to_string())?;
    handles.push(audio.kind());
    let mut builder = MenuBuilder::new(app);
    let single = targets.len() == 1;
    if single {
        let id = target.id;
        let web = target.url.starts_with("https://") || target.url.starts_with("http://");
        let owner = app.clone();
        let reload = MenuItemBuilder::new("Reload Tab")
            .enabled(web && !current.sleeping.contains(&id))
            .handler(move |_, _| {
                let _ = webviews::reload(&owner, id, false);
            })
            .build(app)
            .map_err(|e| e.to_string())?;
        let owner = app.clone();
        let duplicate = MenuItemBuilder::new("Duplicate Tab")
            .enabled(state::duplicable_url(&target.url))
            .handler(move |_, _| {
                let owner = owner.clone();
                tauri::async_runtime::spawn(async move {
                    if let Ok(Some(id)) = state::duplicate_tab(&owner, id) {
                        let _ = activate(&owner, id);
                    }
                });
            })
            .build(app)
            .map_err(|e| e.to_string())?;
        if web && !current.sleeping.contains(&id) {
            builder = builder.item(&reload);
            handles.push(reload.kind());
        }
        if state::duplicable_url(&target.url) {
            builder = builder.item(&duplicate);
            handles.push(duplicate.kind());
        }
        for (label, event, enabled) in [
            ("Copy Link", "copy-tab-link", web),
            (
                if bookmarked {
                    "Remove Bookmark"
                } else {
                    "Bookmark Tab"
                },
                "bookmark-tab",
                web && !in_private,
            ),
            (
                "Clear Data for This Site...",
                "clear-tab-site",
                web && !in_private,
            ),
        ] {
            if !enabled {
                continue;
            }
            let owner = app.clone();
            let tab = target.clone();
            let action = MenuItemBuilder::new(label)
                .handler(move |_, _| {
                    let _ = owner.emit_shell(event, &tab);
                })
                .build(app)
                .map_err(|e| e.to_string())?;
            handles.push(action.kind());
            builder = builder.item(&action);
        }
    } else if !in_private {
        let pages: Vec<_> = targets
            .iter()
            .filter(|t| t.url.starts_with("https://") || t.url.starts_with("http://"))
            .cloned()
            .collect();
        let owner = app.clone();
        let save = MenuItemBuilder::new(format!("Bookmark {} Tabs", pages.len()))
            .enabled(!pages.is_empty())
            .handler(move |_, _| {
                let _ = owner.emit_shell("bookmark-selection", &pages);
            })
            .build(app)
            .map_err(|e| e.to_string())?;
        handles.push(save.kind());
        builder = builder.item(&save);
    }
    if single || !in_private {
        builder = builder.separator();
    }
    builder = builder.item(&pin);
    if pair.is_some() && single {
        builder = builder.item(&submenu.build().map_err(|e| e.to_string())?);
    } else {
        let compatible = |t: &state::TabState| {
            t.id != target_id
                && t.space == space
                && t.group == target.group
                && t.pinned == target.pinned
                && !t.url.starts_with("micro://")
        };
        let partner = match targets.len() {
            1 => current
                .tabs
                .iter()
                .filter(|t| compatible(t))
                .max_by_key(|t| t.id == current.active_id),
            2 => targets.iter().find(|t| compatible(t)),
            _ => None,
        };
        let ids = partner
            .filter(|_| !target.url.starts_with("micro://") && current.split.is_none())
            .map(|t| {
                if single && target_id != current.active_id {
                    (t.id, target_id)
                } else if single {
                    (target_id, t.id)
                } else {
                    (targets[0].id, targets[1].id)
                }
            });
        let owner = app.clone();
        let open = MenuItemBuilder::new("Open in Split View")
            .enabled(ids.is_some())
            .handler(move |_, _| {
                if let Some((a, b)) = ids {
                    let app = owner.clone();
                    tauri::async_runtime::spawn(async move {
                        let _ = split(&app, a, b);
                    });
                }
            })
            .build(app)
            .map_err(|e| e.to_string())?;
        handles.push(open.kind());
        builder = builder.item(&open);
    }
    let mut spaces = SubmenuBuilder::new(app, "Move to Space").enabled(current.spaces.len() > 1);
    for destination in current.spaces.iter().filter(|s| s.id != space) {
        let owner = app.clone();
        let ids = selected_ids.clone();
        let space = destination.id;
        let item = MenuItemBuilder::new(
            destination
                .name
                .replace('&', "&&")
                .replace(['\t', '\r', '\n'], " "),
        )
        .handler(move |_, _| {
            let _ = state::organize(
                &owner,
                state::Organization::MoveToSpace {
                    ids: ids.clone(),
                    space,
                },
            );
        })
        .build(app)
        .map_err(|e| e.to_string())?;
        handles.push(item.kind());
        spaces = spaces.item(&item);
    }
    builder = builder
        .item(&spaces.build().map_err(|e| e.to_string())?)
        .item(&group)
        .item(&audio)
        .separator();

    // A split occupies one visual slot at its earliest member.
    let mut ordered = Vec::new();
    let mut seen_pair = false;
    for tab in current.tabs.iter().filter(|t| t.space == space) {
        if let Some(p) = current
            .split
            .as_ref()
            .filter(|p| p.first_id == tab.id || p.second_id == tab.id)
        {
            if !seen_pair {
                ordered.extend(
                    [p.first_id, p.second_id]
                        .into_iter()
                        .map(|id| (id, tab.pinned)),
                );
                seen_pair = true;
            }
        } else {
            ordered.push((tab.id, tab.pinned));
        }
    }
    let mut keep = selected_ids.clone();
    if let Some(p) = &current.split {
        if keep.contains(&p.first_id) || keep.contains(&p.second_id) {
            keep.extend([p.first_id, p.second_id]);
        }
    }
    let boundary = ordered
        .iter()
        .rposition(|(id, _)| keep.contains(id))
        .ok_or("Selection changed")?;
    let candidates = |start| {
        ordered
            .iter()
            .skip(start)
            .filter(|(id, pinned)| !pinned && !keep.contains(id))
            .map(|(id, _)| *id)
            .collect::<Vec<_>>()
    };
    for (label, ids) in [
        (
            if single {
                "Close Tab".to_string()
            } else {
                format!("Close {} Tabs", targets.len())
            },
            selected_ids,
        ),
        ("Close Other Tabs".into(), candidates(0)),
        (
            if vertical {
                "Close Tabs Below"
            } else {
                "Close Tabs to the Right"
            }
            .into(),
            candidates(boundary + 1),
        ),
    ] {
        let owner = app.clone();
        let item = MenuItemBuilder::new(label)
            .enabled(!ids.is_empty())
            .handler(move |_, _| {
                if let [id] = ids.as_slice() {
                    let _ = close(&owner, *id);
                } else {
                    let _ = state::organize(
                        &owner,
                        state::Organization::CloseTabs { ids: ids.clone() },
                    );
                }
            })
            .build(app)
            .map_err(|e| e.to_string())?;
        handles.push(item.kind());
        builder = builder.item(&item);
    }
    let owner = app.clone();
    let restore = MenuItemBuilder::new("Reopen closed tab")
        .enabled(current.can_reopen)
        .handler(move |_, _| {
            let app = owner.clone();
            tauri::async_runtime::spawn(async move {
                if let Err(error) = reopen(&app) {
                    eprintln!("Could not reopen closed tab: {error}");
                }
            });
        })
        .build(app)
        .map_err(|e| e.to_string())?;
    handles.push(restore.kind());
    builder = builder.separator().item(&restore);
    drop(handles);
    let menu = builder.build().map_err(|e| e.to_string())?;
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
    let store = &super::runtime_profile::scope(app).browser;
    let Some((active_id, pages)) = store.restore_targets()? else {
        if let Some(main) = app.get_webview("main") {
            main.set_focus().map_err(|e| e.to_string())?;
        }
        return Ok(());
    };

    // Restore the active page and its split partner on demand in sync_visible.
    super::sleep::mark_restored(app, pages);
    webviews::activate(app, active_id)
}
