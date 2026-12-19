use tauri::{LogicalPosition, LogicalSize, Manager, Window, window::Color};

use super::{BrowserState, constants::CHROME_HEIGHT, state::SplitOrientation};
use std::sync::atomic::{AtomicU32, Ordering};

#[derive(Default)]
pub struct SidebarWidth(AtomicU32);

pub fn set_sidebar_width(window: &Window, width: u32) -> Result<(), String> {
    let inset = window.state::<SidebarWidth>();
    inset.0.store(width.min(360), Ordering::Relaxed);
    let state = super::snapshot(window.app_handle())?;
    apply_browser_bounds(window, &state)
}

pub fn tab_label(id: u32) -> String {
    format!("tab-{id}")
}

pub fn content_bounds(window: &Window) -> Result<(f64, f64, f64, f64), String> {
    let scale = window.scale_factor().map_err(|e| e.to_string())?;
    let size = window.inner_size().map_err(|e| e.to_string())?;
    let width = size.width as f64 / scale;
    let left = window.state::<SidebarWidth>().0.load(Ordering::Relaxed) as f64;
    let top = if left > 0.0 { 40.0 } else { CHROME_HEIGHT };
    let height = (size.height as f64 / scale - top).max(1.0);
    Ok((left, top, (width - left).max(1.0), height))
}

pub fn apply_bounds(window: &Window, id: u32) -> Result<(), String> {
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
