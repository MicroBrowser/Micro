use super::ShellEmitter;
use super::{layout::tab_label, state, webviews};
use std::sync::atomic::{AtomicU32, Ordering};
use tauri::{AppHandle, Emitter, Manager, Webview, Window};

#[derive(Default)]
pub struct Player(AtomicU32);

pub fn current(app: &AppHandle) -> Option<u32> {
    let id = app.try_state::<Player>()?.0.load(Ordering::Acquire);
    (id != 0).then_some(id)
}

// A page may only describe its own current playback, never request a native action.
pub fn report(app: &AppHandle, id: u32, raw: &str) {
    if raw.len() > 96 || current(app) != Some(id) {
        return;
    }
    if let Ok(status) = serde_json::from_str::<(bool, bool, u32, u32, bool)>(raw) {
        let _ = app.emit_to("player", "playback", status);
    }
}

fn set(app: &AppHandle, id: u32) {
    app.state::<Player>().0.store(id, Ordering::Release);
    let _ = app.emit_shell("floating-tab", id);
}

fn page(app: &AppHandle, id: u32) -> Result<Webview, String> {
    app.get_webview(&tab_label(id))
        .ok_or_else(|| "Open a page with a video first".into())
}

pub fn resize(window: &Window) {
    let app = window.app_handle();
    if let Some(id) = current(app) {
        if let (Ok(view), Ok(size), Ok(scale)) =
            (page(app, id), window.inner_size(), window.scale_factor())
        {
            let _ = super::layout::set_bounds(
                &view,
                0.,
                0.,
                size.width as f64 / scale,
                (size.height as f64 / scale - 64.).max(1.),
            );
        }
    }
}

pub fn restore(app: &AppHandle, id: u32) -> Result<(), String> {
    if current(app) != Some(id) {
        return Ok(());
    }
    if let Ok(view) = page(app, id) {
        let main = app.get_window("main").ok_or("Browser closed")?;
        view.reparent(&main).map_err(|e| e.to_string())?;
        let _ = view.eval("window.__microFloat?.('restore')");
    }
    set(app, 0);
    if let Some(player) = app.get_window("player") {
        let _ = player.destroy();
    }
    Ok(())
}

#[cfg(windows)]
fn eligible(view: &Webview, auto: bool) -> Result<(), String> {
    use webview2_com::ExecuteScriptCompletedHandler;
    use windows::core::HSTRING;
    let (tx, rx) = std::sync::mpsc::channel();
    let script =
        include_str!("player.js").replace("AUTO_MODE", if auto { "true" } else { "false" });
    view.with_webview(move |v| unsafe {
        if let Ok(core) = v.controller().CoreWebView2() {
            let _ = core.ExecuteScript(
                &HSTRING::from(script.as_str()),
                &ExecuteScriptCompletedHandler::create(Box::new(move |result, value| {
                    result?;
                    let _ = tx.send(value == "true");
                    Ok(())
                })),
            );
        }
    })
    .map_err(|e| e.to_string())?;
    if rx.recv_timeout(std::time::Duration::from_secs(2)) != Ok(true) {
        return Err("No supported video on this page".into());
    }
    Ok(())
}

// Called from a worker so WebView2 can deliver the script result on its UI thread.
pub fn control(app: &AppHandle, id: u32, action: &str) -> Result<(), String> {
    if let Some(source) = current(app) {
        let view = page(app, source)?;
        match action {
            "auto" => return Ok(()),
            "pause" | "back" | "skip" | "mute" | "status" => {
                return view
                    .eval(format!("window.__microFloat?.('{action}')"))
                    .map_err(|e| e.to_string());
            }
            seek if seek.starts_with("seek:") => {
                let seconds = seek[5..].parse::<u32>().map_err(|_| "Invalid position")?;
                return view
                    .eval(format!("window.__microFloat?.('seek',{seconds})"))
                    .map_err(|e| e.to_string());
            }
            "return" | "toggle" | "close" => {
                restore(app, source)?;
                if action != "close" {
                    super::tabs::activate(app, source)?;
                    if let Some(main) = app.get_window("main") {
                        let _ = main.set_focus();
                    }
                } else {
                    webviews::sync_visible(app)?;
                }
                return Ok(());
            }
            _ => return Err("Unknown video action".into()),
        }
    }
    if !matches!(action, "auto" | "toggle") {
        return Ok(());
    }
    let auto = action == "auto";
    let view = page(app, id)?;
    if view.url().is_ok_and(|url| super::focus::blocked(app, &url)) {
        return Err(super::focus::BLOCKED.into());
    }
    #[cfg(windows)]
    {
        eligible(&view, auto)?;
        let storage = super::profiles::active_web(app)?;
        let player = tauri::WebviewWindowBuilder::new(
            app,
            "player",
            tauri::WebviewUrl::App("index.html#player".into()),
        )
        .data_directory(storage.directory)
        .incognito(super::state::private(app, id))
        .scroll_bar_style(tauri::webview::ScrollBarStyle::FluentOverlay)
        .additional_browser_args(super::WEBVIEW_ARGS)
        .title("Micro · Floating video")
        .always_on_top(true)
        .visible(false)
        .focused(false)
        .inner_size(432., 307.)
        .min_inner_size(292., 210.);
        let player = match storage.identifier {
            Some(id) => player.profile_identifier(id),
            None => player,
        }
        .build()
        .map_err(|e| e.to_string())?;
        let window = app.get_window("player").ok_or("Missing player")?;
        let state = state::snapshot(app)?;
        let visible = state.active_id == id
            || state
                .split
                .as_ref()
                .is_some_and(|p| p.first_id == id || p.second_id == id);
        if visible == auto || !state.tabs.iter().any(|t| t.id == id) {
            let _ = player.destroy();
            return Ok(());
        }
        if let Err(err) = view.reparent(&window) {
            let _ = player.destroy();
            return Err(err.to_string());
        }
        set(app, id);
        resize(&window);
        let _ = view.with_webview(|v| unsafe {
            use windows::Win32::{Foundation::HWND, Graphics::Gdi::SetWindowRgn};
            let mut host = HWND::default();
            if v.controller().ParentWindow(&mut host).is_ok() && !host.is_invalid() {
                SetWindowRgn(host, None, true);
            }
        });
        if let Err(e) = view
            .eval("window.__microFloat?.('show')")
            .and_then(|_| view.show())
            .and_then(|_| player.show())
        {
            restore(app, id)?;
            webviews::sync_visible(app)?;
            return Err(e.to_string());
        }
        webviews::sync_visible(app)?;
    }
    Ok(())
}
