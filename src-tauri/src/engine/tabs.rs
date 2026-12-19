use tauri::{AppHandle, Manager};

use super::state::{ActiveTab, set_active};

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

pub fn close(app: &AppHandle, id: u32) -> Result<(), String> {
    let is_active = app
        .state::<ActiveTab>()
        .0
        .lock()
        .map(|guard| *guard == Some(id))
        .unwrap_or(false);
    if is_active {
        set_active(app, None);
    }
    if let Some(webview) = app.get_webview(&super::layout::tab_label(id)) {
        webview.close().map_err(|e| e.to_string())?;
    }
    Ok(())
}
