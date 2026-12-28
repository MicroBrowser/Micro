use std::{
    collections::BTreeSet,
    fs,
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::Url;

#[derive(serde::Deserialize)]
pub struct Change {
    origin: String,
    allow: bool,
}

pub struct Sites {
    file: PathBuf,
    entries: Mutex<BTreeSet<String>>,
}

fn origin(value: &str) -> Option<String> {
    let url = Url::parse(value).ok()?;
    if !matches!(url.scheme(), "http" | "https")
        || !url.username().is_empty()
        || url.password().is_some()
        || matches!(
            url.host_str(),
            None | Some("micro.internal" | "tauri.localhost")
        )
    {
        return None;
    }
    Some(url.origin().ascii_serialization())
}

impl Sites {
    pub fn open(data: &Path) -> Self {
        let file = data.join("popup-sites.json");
        let sites = fs::read(&file)
            .ok()
            .and_then(|bytes| serde_json::from_slice(&bytes).ok())
            .unwrap_or_default();
        Self {
            file,
            entries: Mutex::new(sites),
        }
    }
    pub fn configure(&self, change: Option<Change>) -> Result<Vec<String>, String> {
        let mut sites = self.entries.lock().map_err(|e| e.to_string())?;
        if let Some(change) = change {
            let site = origin(&change.origin).ok_or("Enter an HTTP or HTTPS site address.")?;
            let mut next = sites.clone();
            if change.allow {
                next.insert(site);
            } else {
                next.remove(&site);
            }
            fs::write(
                &self.file,
                serde_json::to_vec(&next).map_err(|e| e.to_string())?,
            )
            .map_err(|e| e.to_string())?;
            *sites = next;
        }
        Ok(sites.iter().cloned().collect())
    }
    fn admits(&self, clicked: bool, private: bool, top: &str, frame: &str) -> bool {
        let Some(site) = origin(top) else {
            return false;
        };
        clicked
            || (!private
                && origin(frame).as_ref() == Some(&site)
                && self.entries.lock().is_ok_and(|sites| sites.contains(&site)))
    }
}

#[cfg(any(windows, test))]
#[derive(Clone, Default)]
pub struct Gesture(std::rc::Rc<std::cell::Cell<Option<std::time::Instant>>>);

#[cfg(any(windows, test))]
impl Gesture {
    pub fn record(&self) {
        self.0.set(Some(std::time::Instant::now()));
    }
    fn consume(&self) -> bool {
        self.0
            .take()
            .is_some_and(|at| at.elapsed() < std::time::Duration::from_secs(2))
    }
}

#[cfg(windows)]
pub fn watch_frames(
    core: &webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2,
    gesture: Gesture,
    signal: String,
) -> windows::core::Result<()> {
    use webview2_com::{
        FrameChildFrameCreatedEventHandler, FrameCreatedEventHandler,
        FrameWebMessageReceivedEventHandler,
        Microsoft::Web::WebView2::Win32::{
            ICoreWebView2_4, ICoreWebView2Frame2, ICoreWebView2Frame7,
            ICoreWebView2FrameCreatedEventArgs,
        },
        take_pwstr,
    };
    use windows::core::{Interface, PWSTR};

    // WebView2 delivers iframe messages on the frame itself. Keep the main
    // page's command bridge private and accept only this view's input signal.
    fn watch(
        args: Option<ICoreWebView2FrameCreatedEventArgs>,
        gesture: Gesture,
        signal: &str,
    ) -> windows::core::Result<()> {
        let Some(args) = args else { return Ok(()) };
        unsafe {
            let frame = args.Frame()?;
            let input = gesture.clone();
            let expected = signal.to_owned();
            frame
                .cast::<ICoreWebView2Frame2>()?
                .add_WebMessageReceived(
                    &FrameWebMessageReceivedEventHandler::create(Box::new(move |_, message| {
                        if let Some(message) = message {
                            let mut text = PWSTR::null();
                            if message.TryGetWebMessageAsString(&mut text).is_ok()
                                && take_pwstr(text) == expected
                            {
                                input.record();
                            }
                        }
                        Ok(())
                    })),
                    &mut 0,
                )?;
            if let Ok(parent) = frame.cast::<ICoreWebView2Frame7>() {
                let signal = signal.to_owned();
                parent.add_FrameCreated(
                    &FrameChildFrameCreatedEventHandler::create(Box::new(move |_, child| {
                        watch(child, gesture.clone(), &signal)
                    })),
                    &mut 0,
                )?;
            }
            Ok(())
        }
    }
    unsafe {
        core.cast::<ICoreWebView2_4>()?.add_FrameCreated(
            &FrameCreatedEventHandler::create(Box::new(move |_, args| {
                watch(args, gesture.clone(), &signal)
            })),
            &mut 0,
        )
    }
}

#[cfg(windows)]
pub fn attach(
    core: &webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2,
    app: &tauri::AppHandle,
    id: u32,
    private: bool,
    gesture: Gesture,
) -> windows::core::Result<()> {
    use super::{ShellEmitter, payloads::OpenTabPayload};
    use webview2_com::{
        Microsoft::Web::WebView2::Win32::{
            ICoreWebView2NewWindowRequestedEventArgs2, ICoreWebView2NewWindowRequestedEventArgs3,
        },
        NewWindowRequestedEventHandler, take_pwstr,
    };
    use windows::core::{BOOL, Interface, PWSTR};
    let app = app.clone();
    let sites = super::runtime_profile::scope(&app).popups.clone();
    // Wry marks requests handled when no Tauri handler is installed. Run after
    // it and release only approved popups to WebView2's native WindowProxy.
    unsafe {
        core.add_NewWindowRequested(
            &NewWindowRequestedEventHandler::create(Box::new(move |sender, args| {
                let (Some(sender), Some(args)) = (sender, args) else {
                    return Ok(());
                };
                args.SetHandled(true)?;
                if super::media::retained(&app, id)
                    || !std::sync::Arc::ptr_eq(&sites, &super::runtime_profile::scope(&app).popups)
                {
                    return Ok(());
                }
                let mut user = BOOL::default();
                args.IsUserInitiated(&mut user)?;
                let clicked = user.as_bool() && gesture.consume();
                let mut ptr = PWSTR::null();
                sender.Source(&mut ptr)?;
                let top = take_pwstr(ptr);
                let frame = if clicked {
                    String::new()
                } else {
                    let mut src = PWSTR::null();
                    args.cast::<ICoreWebView2NewWindowRequestedEventArgs3>()?
                        .OriginalSourceFrameInfo()?
                        .Source(&mut src)?;
                    take_pwstr(src)
                };
                if !sites.admits(clicked, private, &top, &frame) {
                    // Report only the requesting site, never a login URL or token.
                    if !private && let Some(site) = origin(&top) {
                        let embedded = origin(&frame).as_ref() != Some(&site);
                        let _ = app.emit_shell("popup-blocked", (id, site, embedded));
                    }
                    return Ok(());
                }
                let mut target = PWSTR::null();
                args.Uri(&mut target)?;
                let target = take_pwstr(target);
                if target.is_empty() || target == "about:blank" {
                    return args.SetHandled(false);
                }
                let Ok(url) = Url::parse(&target) else {
                    return Ok(());
                };
                if origin(&target).is_none() || super::focus::blocked(&app, &url) {
                    return Ok(());
                }
                let features = args.WindowFeatures()?;
                let (mut sized, mut positioned, mut toolbar) =
                    (BOOL::default(), BOOL::default(), BOOL::default());
                features.HasSize(&mut sized)?;
                features.HasPosition(&mut positioned)?;
                features.ShouldDisplayToolbar(&mut toolbar)?;
                // A named login window can omit dimensions and still need its opener.
                let named = args
                    .cast::<ICoreWebView2NewWindowRequestedEventArgs2>()
                    .is_ok_and(|request| {
                        let mut name = PWSTR::null();
                        if request.Name(&mut name).is_err() || name.is_null() {
                            return false;
                        }
                        let name = take_pwstr(name);
                        !name.is_empty() && !name.eq_ignore_ascii_case("_blank")
                    });
                if named
                    || !clicked
                    || sized.as_bool()
                    || positioned.as_bool()
                    || !toolbar.as_bool()
                {
                    return args.SetHandled(false);
                }
                if private {
                    let _ = app.emit_shell("private-link", url.as_str());
                } else {
                    let _ = app.emit_shell("tab-open-request", OpenTabPayload { url: target });
                }
                Ok(())
            })),
            &mut 0,
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn popup_input_is_single_use() {
        let gesture = Gesture::default();
        assert!(!gesture.consume());
        gesture.record();
        assert!(gesture.clone().consume());
        assert!(!gesture.consume());
        gesture.0.set(Some(
            std::time::Instant::now() - std::time::Duration::from_secs(3),
        ));
        assert!(!gesture.consume());
    }

    #[test]
    fn popup_policy() {
        let path = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
        fs::create_dir(&path).unwrap();
        let sites = Sites::open(&path);
        let top = "https://example.org/login";
        assert!(sites.admits(true, true, top, ""));
        assert!(!sites.admits(false, false, top, top));
        assert_eq!(
            sites
                .configure(Some(Change {
                    origin: top.into(),
                    allow: true
                }))
                .unwrap(),
            ["https://example.org"]
        );
        let sites = Sites::open(&path);
        assert!(sites.admits(false, false, top, "https://example.org"));
        for other in [
            "https://other.example.org",
            "http://example.org",
            "https://example.org:444",
            "about:blank",
        ] {
            assert!(!sites.admits(false, false, top, other));
        }
        assert!(!sites.admits(false, true, top, top));
        assert!(!sites.admits(true, false, "http://micro.internal", ""));
        sites
            .configure(Some(Change {
                origin: top.into(),
                allow: false,
            }))
            .unwrap();
        assert!(!sites.admits(false, false, top, top));
        fs::remove_file(path.join("popup-sites.json")).unwrap();
        fs::remove_dir(path).unwrap();
    }
}
