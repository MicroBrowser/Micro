//! WebView2 already downloads the document icon and knows which tab is audible.
use super::{layout::tab_label, state};
use std::{collections::BTreeMap, sync::Mutex};
use tauri::{AppHandle, Emitter, Manager};

#[derive(Default)]
pub struct Icons(Mutex<BTreeMap<String, String>>);

pub fn icons(app: &AppHandle) -> Result<BTreeMap<String, String>, String> {
    Ok(app
        .state::<Icons>()
        .0
        .lock()
        .map_err(|e| e.to_string())?
        .clone())
}

#[cfg(windows)]
fn icon(app: &AppHandle, id: u32, url: &str, png: &[u8]) {
    use base64::{Engine, engine::general_purpose::STANDARD};
    if !png.starts_with(b"\x89PNG\r\n\x1a\n") || png.len() > 65536 {
        return;
    }
    let Ok(tabs) = state::tabs(app) else { return };
    if !tabs.iter().any(|t| t.id == id && t.url == url) {
        return;
    }
    let Ok(page) = tauri::Url::parse(url) else {
        return;
    };
    if !matches!(page.scheme(), "http" | "https") {
        return;
    }
    let origin = page.origin().ascii_serialization();
    let data = format!("data:image/png;base64,{}", STANDARD.encode(png));
    let Some(cache) = app.try_state::<Icons>() else {
        return;
    };
    if let Ok(mut icons) = cache.0.lock() {
        if icons.get(&origin) == Some(&data) {
            return;
        }
        if icons.len() >= 128 {
            icons.pop_first();
        }
        icons.insert(origin.clone(), data.clone());
    }
    let _ = app.emit_to("main", "page-icon", (origin, data));
}

pub fn mute(app: &AppHandle, ids: Vec<u32>, muted: bool) -> Result<(), String> {
    let tabs = state::tabs(app)?;
    for tab in tabs.into_iter().filter(|t| ids.contains(&t.id)) {
        #[cfg(windows)]
        if let Some(view) = app.get_webview(&tab_label(tab.id)) {
            view.with_webview(move |v| unsafe {
                use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2_8;
                use windows::core::Interface;
                if let Ok(audio) = v
                    .controller()
                    .CoreWebView2()
                    .and_then(|c| c.cast::<ICoreWebView2_8>())
                {
                    let _ = audio.SetIsMuted(muted);
                }
            })
            .map_err(|e| e.to_string())?;
        }
        state::audio(app, tab.id, None, Some(muted));
    }
    Ok(())
}

#[cfg(windows)]
pub fn observe(app: &AppHandle, id: u32, view: &tauri::Webview) {
    use webview2_com::{
        FaviconChangedEventHandler, GetFaviconCompletedHandler,
        IsDocumentPlayingAudioChangedEventHandler, IsMutedChangedEventHandler,
        Microsoft::Web::WebView2::Win32::*,
    };
    use windows::core::{BOOL, Interface};
    let owner = app.clone();
    let muted = state::tabs(app).is_ok_and(|tabs| tabs.iter().any(|t| t.id == id && t.muted));
    let _ = view.with_webview(move |v| unsafe {
        let Ok(core) = v.controller().CoreWebView2() else {
            return;
        };
        super::notifications::observe(&owner, &core);
        let mut token = 0;
        if let Ok(audio) = core.cast::<ICoreWebView2_8>() {
            if muted {
                let _ = audio.SetIsMuted(true);
            }
            let app = owner.clone();
            let _ = audio.add_IsDocumentPlayingAudioChanged(
                &IsDocumentPlayingAudioChangedEventHandler::create(Box::new(move |sender, _| {
                    if let Some(source) = sender {
                        let mut playing = BOOL::default();
                        source
                            .cast::<ICoreWebView2_8>()?
                            .IsDocumentPlayingAudio(&mut playing)?;
                        state::audio(&app, id, Some(playing.as_bool()), None);
                    }
                    Ok(())
                })),
                &mut token,
            );
            let app = owner.clone();
            let _ = audio.add_IsMutedChanged(
                &IsMutedChangedEventHandler::create(Box::new(move |sender, _| {
                    if let Some(source) = sender {
                        let mut muted = BOOL::default();
                        source.cast::<ICoreWebView2_8>()?.IsMuted(&mut muted)?;
                        state::audio(&app, id, None, Some(muted.as_bool()));
                    }
                    Ok(())
                })),
                &mut token,
            );
        }
        if let Ok(icons) = core.cast::<ICoreWebView2_15>() {
            let _ = icons.add_FaviconChanged(
                &FaviconChangedEventHandler::create(Box::new(move |sender, _| {
                    let Some(source) = sender else { return Ok(()) };
                    let app = owner.clone();
                    let mut uri = windows::core::PWSTR::null();
                    source.Source(&mut uri)?;
                    let url = webview2_com::take_pwstr(uri);
                    source.cast::<ICoreWebView2_15>()?.GetFavicon(
                        COREWEBVIEW2_FAVICON_IMAGE_FORMAT_PNG,
                        &GetFaviconCompletedHandler::create(Box::new(move |status, stream| {
                            if let Some(stream) = status.ok().and(stream) {
                                let mut bytes = vec![0u8; 65537];
                                let mut n = 0;
                                if stream
                                    .Read(bytes.as_mut_ptr().cast(), 65537, Some(&mut n))
                                    .is_ok()
                                {
                                    icon(&app, id, &url, &bytes[..n as usize]);
                                }
                            }
                            Ok(())
                        })),
                    )?;
                    Ok(())
                })),
                &mut token,
            );
        }
    });
}
