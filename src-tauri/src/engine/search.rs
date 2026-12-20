//! Temporary, viewport-only backdrops for the trusted search UI.
#[cfg(windows)]
use super::layout::tab_label;
use super::webviews;
use std::{
    collections::HashMap,
    sync::atomic::{AtomicBool, Ordering},
};
use tauri::{AppHandle, Manager, Webview};

#[derive(Default)]
pub struct Search(AtomicBool);

pub fn open(app: &AppHandle) -> bool {
    app.try_state::<Search>()
        .is_some_and(|s| s.0.load(Ordering::Relaxed))
}

pub fn set_open(app: &AppHandle, open: bool) -> Result<(), String> {
    app.state::<Search>().0.store(open, Ordering::Relaxed);
    if open {
        webviews::hide_all(app)
    } else {
        webviews::sync_visible(app)
    }
}

pub async fn backdrop(shell: Webview) -> Result<HashMap<u32, String>, String> {
    if shell.label() != "main" {
        return Err("Only the browser window can request a backdrop".into());
    }
    #[cfg(windows)]
    let app = shell.app_handle();
    shell.set_focus().map_err(|e| e.to_string())?;
    #[cfg(windows)]
    {
        use base64::{Engine, engine::general_purpose::STANDARD};
        use webview2_com::{
            CapturePreviewCompletedHandler,
            Microsoft::Web::WebView2::Win32::COREWEBVIEW2_CAPTURE_PREVIEW_IMAGE_FORMAT_JPEG,
        };
        use windows::Win32::{
            System::Com::{STREAM_SEEK_END, STREAM_SEEK_SET},
            UI::Shell::SHCreateMemStream,
        };
        let state = super::snapshot(app)?;
        let ids = state
            .split
            .map_or_else(|| vec![state.active_id], |p| vec![p.first_id, p.second_id]);
        let (tx, mut rx) = tauri::async_runtime::channel(2);
        for id in ids {
            if state.failed.contains(&id) || state.sleeping.contains(&id) {
                continue;
            }
            let Some(view) = app.get_webview(&tab_label(id)) else {
                continue;
            };
            let sender = tx.clone();
            let _ = view.with_webview(move |v| unsafe {
                let Ok(core) = v.controller().CoreWebView2() else {
                    return;
                };
                let Some(stream) = SHCreateMemStream(None) else {
                    return;
                };
                let image = stream.clone();
                let _ = core.CapturePreview(
                    COREWEBVIEW2_CAPTURE_PREVIEW_IMAGE_FORMAT_JPEG,
                    &stream,
                    &CapturePreviewCompletedHandler::create(Box::new(move |status| {
                        status?;
                        if sender.is_closed() {
                            return Ok(());
                        }
                        let mut size = 0;
                        image.Seek(0, STREAM_SEEK_END, Some(&mut size))?;
                        if size == 0 || size > 3_000_000 {
                            return Ok(());
                        }
                        image.Seek(0, STREAM_SEEK_SET, None)?;
                        let mut bytes = vec![0u8; size as usize];
                        let mut read = 0;
                        image
                            .Read(bytes.as_mut_ptr().cast(), size as u32, Some(&mut read))
                            .ok()?;
                        if read as u64 == size {
                            let _ = sender.try_send((id, bytes));
                        }
                        Ok(())
                    })),
                );
            });
        }
        drop(tx);
        let mut frames = HashMap::new();
        // A stalled renderer must never block the address field.
        let _ = tokio::time::timeout(std::time::Duration::from_millis(250), async {
            while let Some((id, image)) = rx.recv().await {
                frames.insert(id, STANDARD.encode(image));
            }
        })
        .await;
        Ok(frames)
    }
    #[cfg(not(windows))]
    Ok(HashMap::new())
}
