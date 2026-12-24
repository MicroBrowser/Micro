use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{AppHandle, Manager};
#[derive(Default)]
pub struct Policy(AtomicBool);

pub fn configure(app: &AppHandle, block: bool) {
    if let Some(policy) = app.try_state::<Policy>() {
        policy.0.store(block, Ordering::Release);
    }
}

#[cfg(windows)]
pub fn observe(
    app: &AppHandle,
    id: u32,
    core: &webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2,
) {
    use webview2_com::{
        Microsoft::Web::WebView2::Win32::*, NotificationReceivedEventHandler,
        PermissionRequestedEventHandler,
    };
    use windows::core::Interface;
    fn blocked(app: &AppHandle) -> bool {
        app.try_state::<Policy>()
            .is_some_and(|p| p.0.load(Ordering::Acquire))
    }
    let permissions = app.clone();
    let notifications = app.clone();
    let mut token = 0;
    unsafe {
        let _ = core.add_PermissionRequested(
            &PermissionRequestedEventHandler::create(Box::new(move |_, args| {
                if let Some(args) = args
                    .filter(|_| blocked(&permissions) || super::media::retained(&permissions, id))
                {
                    let mut kind = COREWEBVIEW2_PERMISSION_KIND::default();
                    args.PermissionKind(&mut kind)?;
                    if kind == COREWEBVIEW2_PERMISSION_KIND_NOTIFICATIONS
                        || super::media::retained(&permissions, id)
                    {
                        // Global quiet mode must not overwrite an origin's saved preference.
                        args.cast::<ICoreWebView2PermissionRequestedEventArgs3>()?
                            .SetSavesInProfile(false)?;
                        args.SetState(COREWEBVIEW2_PERMISSION_STATE_DENY)?;
                    }
                }
                Ok(())
            })),
            &mut token,
        );
        if let Ok(view) = core.cast::<ICoreWebView2_24>() {
            let _ = view.add_NotificationReceived(
                &NotificationReceivedEventHandler::create(Box::new(move |_, args| {
                    if let Some(args) = args.filter(|_| {
                        blocked(&notifications) || super::media::retained(&notifications, id)
                    }) {
                        args.SetHandled(true)?;
                        args.Notification()?.ReportClosed()?;
                    }
                    // Leave permitted notifications with WebView2 and Windows.
                    Ok(())
                })),
                &mut token,
            );
        }
    }
}
