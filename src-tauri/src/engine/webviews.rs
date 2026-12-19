use tauri::webview::{NewWindowResponse, PageLoadEvent};
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, webview::WebviewBuilder};

use super::constants::INTERNAL_HOST;
use super::layout::{content_bounds, tab_label, webview_background};
use super::payloads::{NavigatedPayload, OpenTabPayload, TitlePayload};
use super::state::set_active;
use super::tabs::hide_other_tabs;

pub const KEY_SCRIPT: &str = r#"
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
      window.location.href = "https://micro.internal/new-tab";
      return;
    }
    if (event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey && !editable) {
      event.preventDefault();
      event.stopPropagation();
      window.location.href = "https://micro.internal/search";
    }
  }, true);
})();
"#;

pub fn load_page(app: AppHandle, id: u32, url: String, dark: bool) -> Result<(), String> {
    let label = tab_label(id);
    let parsed: tauri::Url = url.parse().map_err(|e| format!("invalid url: {e}"))?;
    let window = app
        .get_window("main")
        .ok_or_else(|| "main window not found".to_string())?;
    let (x, y, width, height) = content_bounds(&window)?;
    let background = webview_background(dark);
    set_active(&app, Some(id));

    if let Some(webview) = app.get_webview(&label) {
        webview.navigate(parsed).map_err(|e| e.to_string())?;
        let _ = webview.set_background_color(Some(background));
        webview
            .set_position(tauri::LogicalPosition::new(x, y))
            .map_err(|e| e.to_string())?;
        webview
            .set_size(tauri::LogicalSize::new(width, height))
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

    let builder = WebviewBuilder::new(&label, WebviewUrl::External(parsed))
        .initialization_script(KEY_SCRIPT)
        .background_color(background)
        .on_navigation(move |url| {
            if url.host_str() == Some(INTERNAL_HOST) {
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
            tauri::LogicalPosition::new(x, y),
            tauri::LogicalSize::new(width, height),
        )
        .map_err(|e| e.to_string())?;

    hide_other_tabs(&app, Some(id));
    if let Some(webview) = app.get_webview(&label) {
        webview
            .set_position(tauri::LogicalPosition::new(x, y))
            .map_err(|e| e.to_string())?;
        webview
            .set_size(tauri::LogicalSize::new(width, height))
            .map_err(|e| e.to_string())?;
        webview.show().map_err(|e| e.to_string())?;
        webview.set_focus().map_err(|e| e.to_string())?;
    }

    Ok(())
}

pub fn activate(app: &AppHandle, id: u32) -> Result<(), String> {
    set_active(app, Some(id));
    hide_other_tabs(app, Some(id));
    if app.get_webview(&tab_label(id)).is_some() {
        let window = app
            .get_window("main")
            .ok_or_else(|| "main window not found".to_string())?;
        super::layout::apply_bounds(&window, id)?;
        if let Some(webview) = app.get_webview(&tab_label(id)) {
            webview.show().map_err(|e| e.to_string())?;
            webview.set_focus().map_err(|e| e.to_string())?;
        }
    } else if let Some(main) = app.get_webview("main") {
        main.set_focus().map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub fn set_background(app: &AppHandle, dark: bool) -> Result<(), String> {
    let color = webview_background(dark);
    for (webview_label, webview) in app.webviews() {
        if webview_label.starts_with("tab-") {
            let _ = webview.set_background_color(Some(color));
        }
    }
    Ok(())
}

pub fn hide_all(app: &AppHandle) -> Result<(), String> {
    for (webview_label, webview) in app.webviews() {
        if webview_label.starts_with("tab-") {
            webview.hide().map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

pub fn reload(app: &AppHandle, id: u32) -> Result<(), String> {
    if let Some(webview) = app.get_webview(&tab_label(id)) {
        webview.reload().map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub fn history(app: &AppHandle, id: u32, delta: i32) -> Result<(), String> {
    if let Some(webview) = app.get_webview(&tab_label(id)) {
        let script = if delta < 0 {
            "history.back()"
        } else {
            "history.forward()"
        };
        webview.eval(script).map_err(|e| e.to_string())?;
    }
    Ok(())
}
