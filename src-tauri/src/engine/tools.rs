use super::layout::tab_label;
use tauri::{Manager, Webview};

#[derive(Clone, Copy, Default, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Options {
    darken: bool,
    strict: bool,
    #[serde(default)]
    pub block_notifications: bool,
}

#[cfg(windows)]
pub fn apply(view: &Webview, options: Options) {
    use webview2_com::{
        CallDevToolsProtocolMethodCompletedHandler, Microsoft::Web::WebView2::Win32::*,
    };
    use windows::core::{Interface, w};
    let _ = view.with_webview(move |v| unsafe {
        let Ok(core) = v.controller().CoreWebView2() else {
            return;
        };
        if let Ok(profile) = core
            .cast::<ICoreWebView2_13>()
            .and_then(|p| p.Profile())
            .and_then(|p| p.cast::<ICoreWebView2Profile3>())
        {
            let level = if options.strict {
                COREWEBVIEW2_TRACKING_PREVENTION_LEVEL_STRICT
            } else {
                COREWEBVIEW2_TRACKING_PREVENTION_LEVEL_BALANCED
            };
            let _ = profile.SetPreferredTrackingPreventionLevel(level);
        }
        let _ = core.CallDevToolsProtocolMethod(
            w!("Emulation.setAutoDarkModeOverride"),
            if options.darken {
                w!(r#"{"enabled":true}"#)
            } else {
                w!("{}")
            },
            &CallDevToolsProtocolMethodCompletedHandler::create(Box::new(|result, _| result)),
        );
    });
}
#[cfg(not(windows))]
pub fn apply(_: &Webview, _: Options) {}

pub async fn run(shell: Webview, id: u32, action: String) -> Result<String, String> {
    if shell.label() != "main" {
        return Err("Use the browser toolbar".into());
    }
    let app = shell.app_handle();
    if super::state::active_id(app) != Some(id) {
        return Err("Tab changed".into());
    }
    let page = app
        .get_webview(&tab_label(id))
        .ok_or("Open a website first")?;
    #[cfg(windows)]
    match action.as_str() {
        "inspect" => {
            // Open only the requested inspector. Leave WebView2's built-in
            // menu and accelerators disabled after the inspector closes.
            let (tx, mut rx) = tauri::async_runtime::channel(1);
            page.with_webview(move |v| unsafe {
                let result = v
                    .controller()
                    .CoreWebView2()
                    .and_then(|core| core.OpenDevToolsWindow());
                let _ = tx.try_send(result.map_err(|_| "Could not open Web Inspector"));
            })
            .map_err(|e| e.to_string())?;
            rx.recv().await.ok_or("Tab closed")??;
            return Ok(String::new());
        }
        "capture" => {
            use base64::{Engine, engine::general_purpose::STANDARD};
            let image = super::search::frames(app, vec![id], 3000)
                .await?
                .remove(&id)
                .ok_or("Could not capture this page")?;
            let bytes = STANDARD.decode(image).map_err(|e| e.to_string())?;
            return super::downloads::capture(app, &bytes);
        }
        _ => {}
    }
    Err("Page tool unavailable".into())
}
