use serde::Serialize;
use tauri::{
    webview::{NewWindowResponse, PageLoadEvent, WebviewBuilder},
    window::Color,
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, WebviewUrl,
};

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

#[tauri::command]
fn load_page(
    app: AppHandle,
    id: u32,
    url: String,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
) -> Result<(), String> {
    let webview_label = label(id);
    let parsed: tauri::Url = url.parse().map_err(|e| format!("invalid url: {e}"))?;

    if let Some(webview) = app.get_webview(&webview_label) {
        webview.navigate(parsed).map_err(|e| e.to_string())?;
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
    let app_title = app.clone();
    let app_new_tab = app.clone();

    let builder = WebviewBuilder::new(&webview_label, WebviewUrl::External(parsed))
        .background_color(Color(9, 9, 11, 255))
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

    let window = app
        .get_window("main")
        .ok_or_else(|| "main window not found".to_string())?;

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
fn activate_tab(
    app: AppHandle,
    id: u32,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
) -> Result<(), String> {
    hide_other_tabs(&app, Some(id));
    if let Some(webview) = app.get_webview(&label(id)) {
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
fn set_bounds(
    app: AppHandle,
    id: u32,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
) -> Result<(), String> {
    if let Some(webview) = app.get_webview(&label(id)) {
        webview
            .set_position(LogicalPosition::new(x, y))
            .map_err(|e| e.to_string())?;
        webview
            .set_size(LogicalSize::new(width, height))
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn close_webview(app: AppHandle, id: u32) -> Result<(), String> {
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
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            load_page,
            activate_tab,
            set_bounds,
            close_webview,
            reload_page,
            webview_history
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
