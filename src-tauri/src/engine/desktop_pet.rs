use super::ShellEmitter;
use tauri::{Emitter, Manager, Webview};

pub const LABEL: &str = "desktop-pet";

#[tauri::command]
pub fn desktop_pet_search(webview: Webview) -> Result<(), String> {
    if webview.label() != LABEL {
        return Err("Expected the desktop pet".into());
    }
    let window = webview.get_window("main").ok_or("Browser closed")?;
    window.unminimize().map_err(|e| e.to_string())?;
    window.show().map_err(|e| e.to_string())?;
    window.set_focus().map_err(|e| e.to_string())?;
    webview
        .emit_shell("browser-shortcut", "petSearch")
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn desktop_pet(webview: Webview, enabled: bool) -> Result<(), String> {
    if webview.label() != "main" {
        return Err("Only the browser can manage the desktop pet".into());
    }
    let app = webview.app_handle();
    if let Some(window) = app.get_window(LABEL) {
        if !enabled {
            window.destroy().map_err(|e| e.to_string())?;
        }
        return Ok(());
    }
    if !enabled {
        return Ok(());
    }
    #[cfg(not(windows))]
    return Err("Desktop pets require Windows".into());
    #[cfg(windows)]
    {
        let storage = super::profiles::active_web(app)?;
        let builder = tauri::WebviewWindowBuilder::new(
            app,
            LABEL,
            tauri::WebviewUrl::App("index.html#desktop-pet".into()),
        )
        .data_directory(storage.directory)
        .additional_browser_args(super::WEBVIEW_ARGS)
        .title("Micro desktop pet")
        .inner_size(80., 80.)
        .min_inner_size(80., 80.)
        .max_inner_size(80., 80.)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .resizable(false)
        .skip_taskbar(true)
        .always_on_top(true)
        .focused(false)
        .focusable(false)
        .visible(false);
        let builder = match storage.identifier {
            Some(id) => builder.profile_identifier(id),
            None => builder,
        };
        let window = builder.build().map_err(|e| e.to_string())?;
        // Windows applies its minimum caption width before Tao receives
        // the first size constraints, even for a borderless window.
        if let Err(error) = window.set_size(tauri::LogicalSize::new(80., 80.)) {
            let _ = window.destroy();
            return Err(error.to_string());
        }
        Ok(())
    }
}

#[tauri::command]
pub fn desktop_pet_ready(webview: Webview) -> Result<(), String> {
    if webview.label() != LABEL {
        return Err("Expected the desktop pet".into());
    }
    webview
        .emit_to("main", "desktop-pet-ready", ())
        .map_err(|e| e.to_string())
}
