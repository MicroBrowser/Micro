use serde::Serialize;
use std::sync::Mutex;
use tauri::{
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, WebviewUrl, WindowEvent,
    webview::{NewWindowResponse, PageLoadEvent, WebviewBuilder},
    window::Color,
};

// Must match the fixed chrome height in the frontend: h-10 tabs + h-12 toolbar.
const CHROME_HEIGHT: f64 = 88.0;

const KEY_SCRIPT: &str = r#"
(function () {
  window.addEventListener("keydown", function (event) {
    var target = event.target;
    var editable = target && (
      target.tagName === "INPUT" ||
      target.tagName === "TEXTAREA" ||
      target.tagName === "SELECT" ||
      target.isContentEditable
    );
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key && event.key.toLowerCase() === "n") {
      event.preventDefault();
      event.stopPropagation();
      window.location.href = "https://mordo.invalid/new-tab";
      return;
    }
    if (event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey && !editable) {
      event.preventDefault();
      event.stopPropagation();
      window.location.href = "https://mordo.invalid/search";
    }
  }, true);
})();
"#;

struct ActiveTab(Mutex<Option<u32>>);

#[derive(Clone, Serialize)]
struct NavigatedPayload {
    id: u32,
    url: String,
}

#[derive(Clone, Serialize)]
struct TitlePayload {
    id: u32,
    title: String,
}

#[derive(Clone, Serialize)]
struct OpenTabPayload {
    url: String,
}

fn label(id: u32) -> String {
    format!("tab-{id}")
}

fn content_bounds(window: &tauri::Window) -> Result<(f64, f64, f64, f64), String> {
    let scale = window.scale_factor().map_err(|e| e.to_string())?;
    let size = window.inner_size().map_err(|e| e.to_string())?;
    let width = size.width as f64 / scale;
    let height = (size.height as f64 / scale - CHROME_HEIGHT).max(0.0);
    Ok((0.0, CHROME_HEIGHT, width, height))
}

fn apply_bounds(window: &tauri::Window, id: u32) -> Result<(), String> {
    let Some(webview) = window.app_handle().get_webview(&label(id)) else {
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

fn set_active(app: &AppHandle, id: Option<u32>) {
    if let Ok(mut guard) = app.state::<ActiveTab>().0.lock() {
        *guard = id;
    }
}

fn hide_other_tabs(app: &AppHandle, active: Option<u32>) {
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

fn webview_background(dark: bool) -> Color {
    if dark {
        Color(9, 9, 11, 255)
    } else {
        Color(250, 250, 250, 255)
    }
}

fn benchmark_url_from_args() -> Option<String> {
    let args: Vec<String> = std::env::args().collect();
    args.windows(2)
        .find(|pair| pair[0] == "--benchmark-url")
        .map(|pair| pair[1].clone())
        .or_else(|| {
            args.iter()
                .find_map(|arg| arg.strip_prefix("--benchmark-url=").map(str::to_string))
        })
}

fn io_error(error: impl std::fmt::Display) -> std::io::Error {
    std::io::Error::other(error.to_string())
}

#[tauri::command]
fn set_webview_background(app: AppHandle, dark: bool) -> Result<(), String> {
    let color = webview_background(dark);
    for (webview_label, webview) in app.webviews() {
        if webview_label.starts_with("tab-") {
            let _ = webview.set_background_color(Some(color));
        }
    }
    Ok(())
}

#[tauri::command]
fn load_page(app: AppHandle, id: u32, url: String, dark: bool) -> Result<(), String> {
    let webview_label = label(id);
    let parsed: tauri::Url = url.parse().map_err(|e| format!("invalid url: {e}"))?;
    let window = app
        .get_window("main")
        .ok_or_else(|| "main window not found".to_string())?;
    let (x, y, width, height) = content_bounds(&window)?;
    let background = webview_background(dark);
    set_active(&app, Some(id));

    if let Some(webview) = app.get_webview(&webview_label) {
        webview.navigate(parsed).map_err(|e| e.to_string())?;
        let _ = webview.set_background_color(Some(background));
        webview
            .set_position(LogicalPosition::new(x, y))
            .map_err(|e| e.to_string())?;
        webview
            .set_size(LogicalSize::new(width, height))
            .map_err(|e| e.to_string())?;
        hide_other_tabs(&app, Some(id));
        webview.show().map_err(|e| e.to_string())?;
        webview.set_focus().map_err(|e| e.to_string())?;
        return Ok(());
    }

    let app_nav = app.clone();
    let app_keys = app.clone();
    let app_title = app.clone();
    let app_new_tab = app.clone();

    let builder = WebviewBuilder::new(&webview_label, WebviewUrl::External(parsed))
        .initialization_script(KEY_SCRIPT)
        .background_color(background)
        .on_navigation(move |url| {
            if url.host_str() == Some("mordo.invalid") {
                if let Some(main) = app_keys.get_webview("main") {
                    let _ = main.set_focus();
                }
                match url.path() {
                    "/new-tab" => {
                        let _ = app_keys.emit("shortcut-new-tab", ());
                    }
                    "/search" => {
                        let _ = app_keys.emit("shortcut-focus-search", ());
                    }
                    _ => {}
                }
                false
            } else {
                true
            }
        })
        .on_page_load(move |_webview, payload| {
            if matches!(payload.event(), PageLoadEvent::Started) {
                let _ = app_nav.emit(
                    "tab-navigated",
                    NavigatedPayload {
                        id,
                        url: payload.url().to_string(),
                    },
                );
            }
        })
        .on_document_title_changed(move |_webview, title| {
            let _ = app_title.emit("tab-title", TitlePayload { id, title });
        })
        .on_new_window(move |url, _features| {
            let _ = app_new_tab.emit(
                "tab-open-request",
                OpenTabPayload {
                    url: url.to_string(),
                },
            );
            NewWindowResponse::Deny
        });

    window
        .add_child(
            builder,
            LogicalPosition::new(x, y),
            LogicalSize::new(width, height),
        )
        .map_err(|e| e.to_string())?;

    hide_other_tabs(&app, Some(id));
    if let Some(webview) = app.get_webview(&webview_label) {
        webview
            .set_position(LogicalPosition::new(x, y))
            .map_err(|e| e.to_string())?;
        webview
            .set_size(LogicalSize::new(width, height))
            .map_err(|e| e.to_string())?;
        webview.show().map_err(|e| e.to_string())?;
        webview.set_focus().map_err(|e| e.to_string())?;
    }

    Ok(())
}

#[tauri::command]
fn activate_tab(app: AppHandle, id: u32) -> Result<(), String> {
    set_active(&app, Some(id));
    hide_other_tabs(&app, Some(id));
    if app.get_webview(&label(id)).is_some() {
        let window = app
            .get_window("main")
            .ok_or_else(|| "main window not found".to_string())?;
        apply_bounds(&window, id)?;
        if let Some(webview) = app.get_webview(&label(id)) {
            webview.show().map_err(|e| e.to_string())?;
            webview.set_focus().map_err(|e| e.to_string())?;
        }
    } else if let Some(main) = app.get_webview("main") {
        main.set_focus().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn hide_webviews(app: AppHandle) -> Result<(), String> {
    for (webview_label, webview) in app.webviews() {
        if webview_label.starts_with("tab-") {
            webview.hide().map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

#[tauri::command]
fn close_webview(app: AppHandle, id: u32) -> Result<(), String> {
    let is_active = app
        .state::<ActiveTab>()
        .0
        .lock()
        .map(|guard| *guard == Some(id))
        .unwrap_or(false);
    if is_active {
        set_active(&app, None);
    }
    if let Some(webview) = app.get_webview(&label(id)) {
        webview.close().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn reload_page(app: AppHandle, id: u32) -> Result<(), String> {
    if let Some(webview) = app.get_webview(&label(id)) {
        webview.reload().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn webview_history(app: AppHandle, id: u32, delta: i32) -> Result<(), String> {
    if let Some(webview) = app.get_webview(&label(id)) {
        let script = if delta < 0 {
            "history.back()"
        } else {
            "history.forward()"
        };
        webview.eval(script).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let benchmark_url = benchmark_url_from_args();
    tauri::Builder::default()
        .manage(ActiveTab(Mutex::new(None)))
        .plugin(tauri_plugin_opener::init())
        .setup(move |app| {
            if let Some(url) = benchmark_url {
                let url = url.parse::<tauri::Url>().map_err(io_error)?;
                let window = app
                    .get_window("main")
                    .ok_or_else(|| std::io::Error::other("main window not found"))?;
                let main = app
                    .get_webview("main")
                    .ok_or_else(|| std::io::Error::other("main webview not found"))?;
                let scale = window.scale_factor().map_err(io_error)?;
                let size = window.inner_size().map_err(io_error)?;
                let width = size.width as f64 / scale;
                let height = size.height as f64 / scale;

                window
                    .add_child(
                        WebviewBuilder::new("benchmark", WebviewUrl::External(url)),
                        LogicalPosition::new(0.0, 0.0),
                        LogicalSize::new(width, height),
                    )
                    .map_err(io_error)?;
                main.hide().map_err(io_error)?;
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if matches!(event, WindowEvent::Resized(_)) {
                let app = window.app_handle();
                let active = app
                    .state::<ActiveTab>()
                    .0
                    .lock()
                    .ok()
                    .and_then(|guard| *guard);
                if let Some(id) = active {
                    let _ = apply_bounds(window, id);
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            load_page,
            set_webview_background,
            activate_tab,
            hide_webviews,
            close_webview,
            reload_page,
            webview_history
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
