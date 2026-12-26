//! Browser shortcuts are native. Accept only bounded, per-view document events.
use super::{AppHandle, Manager, PagePreferences, page_signal};
use std::{
    cell::Cell,
    time::{Duration, Instant},
};
use webview2_com::{AcceleratorKeyPressedEventHandler, Microsoft::Web::WebView2::Win32::*};
use windows::{
    Win32::UI::Input::KeyboardAndMouse::{GetKeyState, VK_CONTROL, VK_MENU, VK_RMENU, VK_SHIFT},
    Win32::{
        Foundation::{E_INVALIDARG, E_NOTIMPL},
        System::{
            Com::*,
            Variant::{VARIANT, VT_BSTR},
        },
    },
    core::{GUID, HSTRING, PCWSTR, implement},
};

fn chord(key: u32, ctrl: bool, alt: bool, shift: bool, alt_gr: bool) -> Option<String> {
    if !(ctrl || alt) || alt_gr {
        return None;
    }
    let key = match key {
        0x30..=0x39 | 0x41..=0x5a => char::from_u32(key)?.to_string(),
        0x60..=0x69 => char::from_u32(key - 0x30)?.to_string(),
        0x09 => "Tab".into(),
        0x24 => "Home".into(),
        0x25 => "ArrowLeft".into(),
        0x27 => "ArrowRight".into(),
        0xbc => ",".into(),
        0xbb | 0x6b => "+".into(),
        0xbd | 0x6d => "-".into(),
        _ => return None,
    };
    let mut result = String::new();
    if ctrl {
        result.push_str("Ctrl+");
    }
    if alt {
        result.push_str("Alt+");
    }
    if shift && key != "+" {
        result.push_str("Shift+");
    }
    result.push_str(&key);
    Some(result)
}

pub(super) fn shortcuts(
    controller: &ICoreWebView2Controller,
    app: AppHandle,
    id: u32,
) -> windows::core::Result<()> {
    // Ctrl+wheel can change the native scale without a keyboard shortcut.
    let owner = app.clone();
    let zoom_handler =
        webview2_com::ZoomFactorChangedEventHandler::create(Box::new(move |controller, _| {
            use super::ShellEmitter;
            let Some(controller) = controller else {
                return Ok(());
            };
            let mut factor = 1.0;
            unsafe { controller.ZoomFactor(&mut factor)? };
            let percent = (factor * 100.0).round() as u32;
            let label = super::tab_label(id);
            let prefs = owner.state::<PagePreferences>();
            let Ok(mut config) = prefs.0.lock() else {
                return Ok(());
            };
            if config.overrides.get(&label).copied().unwrap_or(config.zoom) == percent {
                return Ok(());
            }
            if percent == config.zoom {
                config.overrides.remove(&label);
            } else {
                config.overrides.insert(label, percent);
            }
            drop(config);
            let _ = owner.emit_shell("page-zoom", (id, percent));
            Ok(())
        }));
    let mut zoom_cookie = 0;
    unsafe { controller.add_ZoomFactorChanged(&zoom_handler, &mut zoom_cookie)? };
    let handler = AcceleratorKeyPressedEventHandler::create(Box::new(move |_, args| unsafe {
        let Some(args) = args else { return Ok(()) };
        let mut kind = Default::default();
        args.KeyEventKind(&mut kind)?;
        if !matches!(
            kind,
            COREWEBVIEW2_KEY_EVENT_KIND_KEY_DOWN | COREWEBVIEW2_KEY_EVENT_KIND_SYSTEM_KEY_DOWN
        ) {
            return Ok(());
        }
        let mut key = 0;
        args.VirtualKey(&mut key)?;
        let down = |vk: u16| GetKeyState(vk as i32) < 0;
        let ctrl = down(VK_CONTROL.0);
        let Some(binding) = chord(
            key,
            ctrl,
            down(VK_MENU.0),
            down(VK_SHIFT.0),
            ctrl && down(VK_RMENU.0),
        ) else {
            return Ok(());
        };
        let action = app
            .state::<PagePreferences>()
            .0
            .lock()
            .ok()
            .and_then(|prefs| prefs.bindings.get(&binding).cloned());
        let Some(action) = action else {
            // A reassigned inspector shortcut must also retire the native default.
            if binding == "Ctrl+Shift+I" {
                use windows::core::Interface;
                if let Ok(keys) = args.cast::<ICoreWebView2AcceleratorKeyPressedEventArgs2>() {
                    keys.SetIsBrowserAcceleratorKeyEnabled(false)?;
                } else {
                    args.SetHandled(true)?;
                }
            }
            return Ok(());
        };
        args.SetHandled(true)?;
        if matches!(key, 0x30..=0x39 | 0x60..=0x69) {
            let mut status = Default::default();
            args.PhysicalKeyStatus(&mut status)?;
            if status.WasKeyDown.as_bool() {
                return Ok(());
            }
        }
        // WebView2 blocks synchronous calls during this callback.
        let owner = app.clone();
        let _ = app.run_on_main_thread(move || page_signal(&owner, id, &action));
        Ok(())
    }));
    let mut cookie = 0;
    unsafe { controller.add_AcceleratorKeyPressed(&handler, &mut cookie) }
}

const MAX_MESSAGE: usize = 16 * 1024;
const MAX_PER_SECOND: u32 = 64;

fn action(msg: String) -> Option<String> {
    if msg.len() > MAX_MESSAGE {
        return None;
    }
    match msg.as_str() {
        "ctrl-down" | "ctrl-up" => Some(msg),
        _ if msg.starts_with("read:")
            && msg.len() <= 8
            && msg[5..].parse::<u8>().is_ok_and(|p| p <= 100) =>
        {
            Some(msg)
        }
        "activate" | "storage" | "address" | "petSearch" | "petMenu" => Some(msg),
        _ if msg.starts_with("pet-at:") && msg.len() <= 16 => Some(msg),
        _ if msg.starts_with("hide-rule:") && msg.len() <= 1200 => Some(msg),
        _ if msg.starts_with("peek:") => Some(msg),
        _ if msg.starts_with("playback:") && msg.len() <= 105 => Some(msg),
        _ => None,
    }
}

#[derive(Default)]
struct Budget(Cell<Option<(Instant, u32)>>);
impl Budget {
    fn admit(&self, now: Instant) -> bool {
        let (start, count) = self
            .0
            .get()
            .filter(|(t, _)| now.duration_since(*t) < Duration::from_secs(1))
            .unwrap_or((now, 0));
        if count >= MAX_PER_SECOND {
            return false;
        }
        self.0.set(Some((start, count + 1)));
        true
    }
}

// Wry reserves WebMessageReceived for Tauri commands. Expose just one
// asynchronous method under an unpredictable name for each view.
#[implement(IDispatch)]
struct PageEvents {
    app: AppHandle,
    id: u32,
    budget: Budget,
    gesture: super::super::popups::Gesture,
}
impl IDispatch_Impl for PageEvents_Impl {
    fn GetTypeInfoCount(&self) -> windows::core::Result<u32> {
        Ok(0)
    }
    fn GetTypeInfo(&self, _: u32, _: u32) -> windows::core::Result<ITypeInfo> {
        Err(E_NOTIMPL.into())
    }
    // No properties or named methods. Only the default callable member exists.
    fn GetIDsOfNames(
        &self,
        _: *const GUID,
        _: *const PCWSTR,
        _: u32,
        _: u32,
        _: *mut i32,
    ) -> windows::core::Result<()> {
        Err(windows::Win32::Foundation::DISP_E_UNKNOWNNAME.into())
    }
    fn Invoke(
        &self,
        member: i32,
        _: *const GUID,
        _: u32,
        flags: DISPATCH_FLAGS,
        params: *const DISPPARAMS,
        result: *mut VARIANT,
        _: *mut EXCEPINFO,
        _: *mut u32,
    ) -> windows::core::Result<()> {
        unsafe {
            let p = params.as_ref().ok_or(E_INVALIDARG)?;
            if member != 0
                || flags != DISPATCH_METHOD
                || p.cArgs != 1
                || p.cNamedArgs != 0
                || p.rgvarg.is_null()
            {
                return Err(E_INVALIDARG.into());
            }
            // COM supplies one VARIANT for the duration of Invoke. Check the tag before borrowing its string.
            let arg = &(*p.rgvarg).Anonymous.Anonymous;
            if arg.vt != VT_BSTR {
                return Err(E_INVALIDARG.into());
            }
            let text = &arg.Anonymous.bstrVal;
            if text.len() <= MAX_MESSAGE && self.budget.admit(Instant::now()) {
                let message = text.to_string();
                if message == "popup-input" {
                    self.gesture.record();
                } else if let Some(msg) = action(message) {
                    page_signal(&self.app, self.id, &msg);
                }
            }
            if !result.is_null() {
                result.write(VARIANT::default());
            }
        }
        Ok(())
    }
}
pub(super) fn attach(
    core: &ICoreWebView2,
    app: AppHandle,
    id: u32,
    token: String,
    gesture: super::super::popups::Gesture,
) -> windows::core::Result<()> {
    let handler: IDispatch = PageEvents {
        app,
        id,
        budget: Budget::default(),
        gesture,
    }
    .into();
    unsafe {
        core.AddHostObjectToScript(
            &HSTRING::from(format!("micro_{token}")),
            &mut VARIANT::from(handler),
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn native_chords_match_the_editor() {
        for (key, c, a, s, label) in [
            (0x54, true, false, false, "Ctrl+T"),
            (0x4e, true, false, true, "Ctrl+Shift+N"),
            (0x09, true, false, true, "Ctrl+Shift+Tab"),
            (0x24, false, true, false, "Alt+Home"),
            (0x25, false, true, false, "Alt+ArrowLeft"),
            (0x27, false, true, false, "Alt+ArrowRight"),
            (0xbb, true, false, true, "Ctrl++"),
            (0x6d, true, false, false, "Ctrl+-"),
            (0xbc, true, false, false, "Ctrl+,"),
            (0x53, true, true, false, "Ctrl+Alt+S"),
        ] {
            assert_eq!(chord(key, c, a, s, false).as_deref(), Some(label));
        }
        assert!(chord(0x53, true, true, false, true).is_none());
        assert!(chord(0x54, false, false, false, false).is_none());
    }
    #[test]
    fn only_bounded_document_messages_are_accepted() {
        for msg in [
            "activate",
            "storage",
            "ctrl-down",
            "ctrl-up",
            "read:100",
            "address",
            "peek:https://example.org/",
            "playback:[true,false,1,2,true]",
        ] {
            assert_eq!(action(msg.into()).as_deref(), Some(msg));
        }
        for msg in [
            "read:101",
            "read:NaN",
            "tab1",
            "ctrl",
            "close",
            "newTab",
            "privateWindow",
            "inspect",
            "link-menu:https://example.org/",
            "",
        ] {
            assert!(action(msg.into()).is_none())
        }
        assert!(action(format!("peek:{}", "x".repeat(MAX_MESSAGE))).is_none());
        assert!(action(format!("hide-rule:{}", "x".repeat(1200))).is_none());
        assert!(action("bad".into()).is_none());
    }
    #[test]
    fn budget_is_per_view_and_recovers() {
        let b = Budget::default();
        let now = Instant::now();
        for _ in 0..MAX_PER_SECOND {
            assert!(b.admit(now))
        }
        assert!(!b.admit(now));
        assert!(Budget::default().admit(now));
        assert!(b.admit(now + Duration::from_secs(1)));
    }
}
