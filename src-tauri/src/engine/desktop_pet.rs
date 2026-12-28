use super::ShellEmitter;
use tauri::{Emitter, Manager, Webview};

#[derive(Default)]
pub struct PetMenu(std::sync::Mutex<Option<tauri::menu::Menu<tauri::Wry>>>);

#[tauri::command]
pub fn pet_menu(webview: Webview) -> Result<(), String> {
    if webview.label() != "main" && !LABELS.contains(&webview.label()) {
        return Err("Expected the browser or desktop pet".into());
    }
    show_menu(&webview.window()).map_err(|err| err.to_string())
}

pub fn show_menu(window: &tauri::Window) -> tauri::Result<()> {
    use tauri::menu::{ContextMenu, MenuBuilder, MenuItemBuilder};
    let main = window
        .get_window("main")
        .ok_or(tauri::Error::WindowNotFound)?;
    let owner = main.clone();
    let settings = MenuItemBuilder::with_id("pet-settings", "Pet settings")
        .handler(move |_, _| {
            let _ = owner.unminimize();
            let _ = owner.show();
            let _ = owner.set_focus();
            let _ = owner.emit_shell("pet-command", "settings");
        })
        .build(window)?;
    let hide = MenuItemBuilder::with_id("pet-hide", "Hide pet")
        .handler(move |_, _| {
            let _ = main.emit_shell("pet-command", "hide");
        })
        .build(window)?;
    let menu = MenuBuilder::new(window)
        .item(&settings)
        .item(&hide)
        .build()?;
    menu.popup(window.clone())?;
    if let Ok(mut slot) = window.state::<PetMenu>().0.lock() {
        *slot = Some(menu);
    }
    Ok(())
}

pub const LABELS: [&str; 3] = ["desktop-pet", "desktop-pet-2", "desktop-pet-3"];

#[tauri::command]
pub async fn desktop_pet_search(webview: Webview, url: String, dark: bool) -> Result<(), String> {
    if !LABELS.contains(&webview.label()) {
        return Err("Expected the desktop pet".into());
    }
    let target = tauri::Url::parse(&url).map_err(|e| e.to_string())?;
    if !matches!(target.scheme(), "http" | "https") {
        return Err("Expected a search website".into());
    }
    let window = webview.get_window("main").ok_or("Browser closed")?;
    super::open_url(webview.app_handle(), target.to_string(), dark, true)?;
    window.unminimize().map_err(|e| e.to_string())?;
    window.show().map_err(|e| e.to_string())?;
    window.set_focus().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn desktop_pet_panel(webview: Webview, open: bool, size: u32) -> Result<(), String> {
    if !LABELS.contains(&webview.label()) {
        return Err("Expected the desktop pet".into());
    }
    let window = webview.window();
    let size = size.clamp(80, 4104);
    let width = if open { 410 } else { size };
    if open {
        for label in LABELS {
            if label != webview.label() {
                let _ = webview.emit_to(label, "desktop-pet-close-chat", ());
            }
        }
    }
    let height = if open { 380 } else { size };
    window.set_focusable(open).map_err(|e| e.to_string())?;
    window
        .set_size(tauri::LogicalSize::new(width, height))
        .map_err(|e| e.to_string())?;
    if open {
        window.set_focus().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub async fn desktop_pet(webview: Webview, count: usize) -> Result<(), String> {
    if webview.label() != "main" {
        return Err("Only the browser can manage the desktop pet".into());
    }
    let app = webview.app_handle();
    if count > LABELS.len() {
        return Err("Too many desktop pets".into());
    }
    for (index, label) in LABELS.into_iter().enumerate() {
        if let Some(window) = app.get_window(label) {
            if index >= count {
                window.destroy().map_err(|e| e.to_string())?;
            }
        } else if index < count {
            create_pet(app, label)?;
        }
    }
    Ok(())
}

fn create_pet(app: &tauri::AppHandle, label: &str) -> Result<(), String> {
    #[cfg(not(windows))]
    return Err("Desktop pets require Windows".into());
    #[cfg(windows)]
    {
        let storage = super::profiles::active_web(app)?;
        let builder = tauri::WebviewWindowBuilder::new(
            app,
            label,
            tauri::WebviewUrl::App("index.html#desktop-pet".into()),
        )
        .data_directory(storage.directory)
        .scroll_bar_style(tauri::webview::ScrollBarStyle::FluentOverlay)
        .additional_browser_args(super::WEBVIEW_ARGS)
        .title("Micro desktop pet")
        .inner_size(80., 80.)
        .min_inner_size(80., 80.)
        .max_inner_size(4104., 4104.)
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
    if !LABELS.contains(&webview.label()) {
        return Err("Expected the desktop pet".into());
    }
    webview
        .emit_to("main", "desktop-pet-ready", webview.label())
        .map_err(|e| e.to_string())
}
