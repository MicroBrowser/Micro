use tauri::{LogicalPosition, LogicalSize, Manager, Window, window::Color};

use super::{BrowserState, constants::CHROME_HEIGHT, state::SplitOrientation};
use std::sync::Mutex;

// Chrome drawn above child WebView2 windows needs a cutout in each visible pane.
#[derive(Default)]
pub struct ToolBounds(Mutex<[Option<[u32; 4]>; 2]>);

pub(super) fn reset_for_profile_switch(app: &tauri::AppHandle) {
    if let Ok(mut bounds) = app.state::<ToolBounds>().0.lock() {
        *bounds = Default::default();
    }
    if let Ok(mut bounds) = app.state::<SuggestionBounds>().0.lock() {
        *bounds = Default::default();
    }
    if let Ok(mut bounds) = app.state::<NoticeBounds>().0.lock() {
        *bounds = Default::default();
    }
    if let Ok(mut insets) = app.state::<Insets>().0.lock() {
        *insets = Default::default();
    }
}

pub fn set_tool_bounds(window: &Window, menu: bool, rect: Option<[u32; 4]>) -> Result<(), String> {
    let bounds = window.state::<ToolBounds>();
    let mut regions = bounds.0.lock().map_err(|e| e.to_string())?;
    let slot = &mut regions[usize::from(menu)];
    if *slot == rect {
        return Ok(());
    }
    *slot = rect;
    drop(regions);
    clip_pages(window, &super::snapshot(window.app_handle())?)
}

#[derive(Default)]
pub struct SuggestionBounds(Mutex<Option<[u32; 4]>>);

#[derive(Default)]
pub struct NoticeBounds(Mutex<Option<[u32; 4]>>);

pub fn set_notice_bounds(window: &Window, rect: Option<[u32; 4]>) -> Result<(), String> {
    *window
        .state::<NoticeBounds>()
        .0
        .lock()
        .map_err(|e| e.to_string())? = rect;
    clip_pages(window, &super::snapshot(window.app_handle())?)
}

pub fn set_suggestion_bounds(window: &Window, rect: Option<[u32; 4]>) -> Result<(), String> {
    *window
        .state::<SuggestionBounds>()
        .0
        .lock()
        .map_err(|e| e.to_string())? = rect;
    clip_pages(window, &super::snapshot(window.app_handle())?)
}

#[derive(Default)]
pub struct Insets(Mutex<ChromeInsets>);

#[derive(Default, Clone, Copy, PartialEq)]
struct ChromeInsets {
    left: u32,
    top: u32,
    overlay: u32,
    controls: bool,
    panel: u32,
}

pub fn set_insets(
    window: &Window,
    left: u32,
    top: u32,
    overlay: u32,
    controls: bool,
    panel: u32,
) -> Result<(), String> {
    let inset = window.state::<Insets>();
    let resized = {
        let mut value = inset.0.lock().map_err(|e| e.to_string())?;
        let next = ChromeInsets {
            left: left.min(376),
            top: top.min(108),
            overlay: overlay.min(376),
            controls,
            panel: panel.min(480),
        };
        if *value == next {
            return Ok(());
        }
        let resized = ChromeInsets {
            overlay: next.overlay,
            ..*value
        } != next;
        *value = next;
        resized
    };
    let state = super::snapshot(window.app_handle())?;
    if resized {
        apply_browser_bounds(window, &state)
    } else {
        clip_pages(window, &state)
    }
}

pub fn tab_label(id: u32) -> String {
    format!("tab-{id}")
}

pub fn content_bounds(window: &Window) -> Result<(f64, f64, f64, f64), String> {
    let scale = window.scale_factor().map_err(|e| e.to_string())?;
    let size = window.inner_size().map_err(|e| e.to_string())?;
    let width = size.width as f64 / scale;
    let ChromeInsets {
        left,
        top,
        panel,
        controls: caption,
        ..
    } = *window
        .state::<Insets>()
        .0
        .lock()
        .map_err(|e| e.to_string())?;
    let edge = if left > 0 { 8.0 } else { 0.0 };
    let left = (left + panel) as f64;
    let top = if top == 0 { CHROME_HEIGHT } else { top as f64 };
    // Translate the entire split together without changing either viewport.
    let reserved = if caption && top >= 8.0 { 8.0 } else { top };
    let height = (size.height as f64 / scale - reserved - edge).max(1.0);
    Ok((left, top, (width - left - edge).max(1.0), height))
}

pub fn apply_bounds(window: &Window, id: u32) -> Result<(), String> {
    if super::video::current(window.app_handle()) == Some(id) {
        return Ok(());
    }
    let Some(webview) = window.app_handle().get_webview(&tab_label(id)) else {
        return Ok(());
    };
    let (x, y, width, height) = content_bounds(window)?;
    webview
        .set_position(LogicalPosition::new(x, y))
        .map_err(|e| e.to_string())?;
    webview
        .set_size(LogicalSize::new(width, height))
        .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn apply_browser_bounds(window: &Window, state: &BrowserState) -> Result<(), String> {
    position_pages(window, state)?;
    clip_pages(window, state)
}

fn position_pages(window: &Window, state: &BrowserState) -> Result<(), String> {
    let Some(split) = state.split.as_ref() else {
        return apply_bounds(window, state.active_id);
    };
    let (x, y, width, height) = content_bounds(window)?;
    let ratio = split.ratio.clamp(0.2, 0.8);
    let gap = 6.0_f64.min(if matches!(split.orientation, SplitOrientation::Stacked) {
        height
    } else {
        width
    });
    let panes = match split.orientation {
        SplitOrientation::SideBySide => {
            let first_width = ((width - gap) * ratio).max(0.0);
            [
                (split.first_id, x, y, first_width, height),
                (
                    split.second_id,
                    x + first_width + gap,
                    y,
                    (width - gap - first_width).max(0.0),
                    height,
                ),
            ]
        }
        SplitOrientation::Stacked => {
            let first_height = ((height - gap) * ratio).max(0.0);
            [
                (split.first_id, x, y, width, first_height),
                (
                    split.second_id,
                    x,
                    y + first_height + gap,
                    width,
                    (height - gap - first_height).max(0.0),
                ),
            ]
        }
    };
    for (id, pane_x, pane_y, pane_width, pane_height) in panes {
        if super::video::current(window.app_handle()) == Some(id) {
            continue;
        }
        if let Some(webview) = window.app_handle().get_webview(&tab_label(id)) {
            webview
                .set_position(LogicalPosition::new(pane_x, pane_y))
                .map_err(|e| e.to_string())?;
            webview
                .set_size(LogicalSize::new(pane_width, pane_height))
                .map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

pub fn webview_background(dark: bool) -> Color {
    if dark {
        Color(9, 9, 11, 255)
    } else {
        Color(250, 250, 250, 255)
    }
}

#[cfg(not(windows))]
fn clip_pages(_: &Window, _: &BrowserState) -> Result<(), String> {
    Ok(())
}

#[cfg(windows)]
fn clip_pages(window: &Window, state: &BrowserState) -> Result<(), String> {
    let ChromeInsets {
        left,
        overlay,
        controls: caption,
        ..
    } = *window
        .state::<Insets>()
        .0
        .lock()
        .map_err(|e| e.to_string())?;
    let scale = window.scale_factor().map_err(|e| e.to_string())?;
    let tools = window
        .try_state::<ToolBounds>()
        .and_then(|state| state.0.lock().ok().map(|v| *v))
        .unwrap_or_default();
    let notice = window
        .try_state::<NoticeBounds>()
        .and_then(|state| state.0.lock().ok().and_then(|v| *v));
    let dropdown = *window
        .state::<SuggestionBounds>()
        .0
        .lock()
        .map_err(|e| e.to_string())?;
    let ids = match &state.split {
        Some(split) => [Some(split.first_id), Some(split.second_id)],
        None => [Some(state.active_id), None],
    };
    for id in ids.into_iter().flatten() {
        if super::video::current(window.app_handle()) == Some(id) {
            continue;
        }
        if let Some(page) = window.get_webview(&tab_label(id)) {
            page.with_webview(move |view| {
                use windows::Win32::{
                    Foundation::{HWND, POINT, RECT},
                    Graphics::Gdi::{
                        CombineRgn, CreateRoundRectRgn, DeleteObject, MapWindowPoints, RGN_DIFF,
                        SetWindowRgn,
                    },
                    UI::WindowsAndMessaging::{GetClientRect, GetParent},
                };
                // The controller owns this page's child HWND. Keep every handle on
                // the UI thread and transfer only the final region to Windows.
                unsafe {
                    let mut host = HWND::default();
                    if view.controller().ParentWindow(&mut host).is_err() || host.is_invalid() {
                        return;
                    }
                    if left == 0
                        && tools.iter().all(Option::is_none)
                        && dropdown.is_none()
                        && notice.is_none()
                    {
                        SetWindowRgn(host, None, true);
                        return;
                    }
                    let Ok(parent) = GetParent(host) else { return };
                    let mut frame = RECT::default();
                    let mut bounds = RECT::default();
                    if GetClientRect(parent, &mut frame).is_err()
                        || GetClientRect(host, &mut bounds).is_err()
                    {
                        return;
                    }
                    let mut origin = [POINT::default()];
                    MapWindowPoints(Some(parent), Some(host), &mut origin);
                    let POINT { x, y } = origin[0];
                    let px = |v: u32| (v as f64 * scale).round() as i32;
                    // Keep the bottom frame exposed when the caption translates a pane.
                    let bottom = if caption {
                        bounds.bottom.min(frame.bottom + y - px(8))
                    } else {
                        bounds.bottom
                    };
                    let page =
                        CreateRoundRectRgn(0, 0, bounds.right + 1, bottom + 1, px(16), px(16));
                    if page.is_invalid() {
                        return;
                    }
                    let exclude = |l, t, r, b, radius| {
                        let mask =
                            CreateRoundRectRgn(x + l, y + t, x + r + 1, y + b + 1, radius, radius);
                        if !mask.is_invalid() {
                            CombineRgn(Some(page), Some(page), Some(mask), RGN_DIFF);
                            let _ = DeleteObject(mask.into());
                        }
                    };
                    for [l, t, r, b] in tools.into_iter().flatten() {
                        exclude(px(l), px(t), px(r), px(b), 0);
                    }
                    if let Some([l, t, r, b]) = dropdown {
                        exclude(px(l), px(t), px(r), px(b), px(20));
                    }
                    if let Some([l, t, r, b]) = notice {
                        exclude(px(l), px(t), px(r), px(b), px(24));
                    }
                    if overlay > 8 {
                        exclude(px(8), px(8), px(overlay), frame.bottom - px(8), px(16));
                    }
                    if SetWindowRgn(host, Some(page), true) == 0 {
                        let _ = DeleteObject(page.into());
                    }
                }
            })
            .map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}
