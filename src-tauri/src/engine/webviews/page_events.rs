//! Browser shortcuts are native. Only document-specific events cross the isolated bridge.
use super::{AppHandle, Manager, PagePreferences, page_signal};
use std::{
    cell::Cell,
    time::{Duration, Instant},
};
use webview2_com::{
    AcceleratorKeyPressedEventHandler, CallDevToolsProtocolMethodCompletedHandler,
    DevToolsProtocolEventReceivedEventHandler, Microsoft::Web::WebView2::Win32::*, take_pwstr,
};
use windows::{
    Win32::UI::Input::KeyboardAndMouse::{GetKeyState, VK_CONTROL, VK_MENU, VK_RMENU, VK_SHIFT},
    core::{HSTRING, PWSTR, w},
};

fn chord(key: u32, ctrl: bool, alt: bool, shift: bool, alt_gr: bool) -> Option<String> {
    if !(ctrl || alt) || alt_gr {
        return None;
    }
    let key = match key {
        0x30..=0x39 | 0x41..=0x5a => char::from_u32(key)?.to_string(),
        0x09 => "Tab".into(),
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
        let Some(action) = action else { return Ok(()) };
        args.SetHandled(true)?;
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

#[derive(serde::Deserialize)]
struct BindingCall {
    name: String,
    payload: String,
}

fn action(json: &str, binding: &str) -> Option<String> {
    if json.len() > MAX_MESSAGE * 2 {
        return None;
    }
    let call: BindingCall = serde_json::from_str(json).ok()?;
    let msg = call.payload;
    if call.name != binding || msg.len() > MAX_MESSAGE {
        return None;
    }
    match msg.as_str() {
        "activate" | "storage" | "address" => Some(msg),
        _ if msg.starts_with("peek:") || msg.starts_with("link-menu:") => Some(msg),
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

pub(super) fn attach(
    core: &ICoreWebView2,
    app: AppHandle,
    id: u32,
    token: String,
    script: String,
) -> windows::core::Result<()> {
    let world = format!("micro-{token}");
    let name = format!("__micro_{token}");
    let binding = name.clone();
    let budget = Budget::default();
    unsafe {
        let receiver = core.GetDevToolsProtocolEventReceiver(w!("Runtime.bindingCalled"))?;
        let handler =
            DevToolsProtocolEventReceivedEventHandler::create(Box::new(move |_, args| {
                let Some(args) = args else { return Ok(()) };
                if !budget.admit(Instant::now()) {
                    return Ok(());
                }
                let mut json = PWSTR::null();
                args.ParameterObjectAsJson(&mut json)?;
                if let Some(msg) = action(&take_pwstr(json), &binding) {
                    page_signal(&app, id, &msg)
                }
                Ok(())
            }));
        let mut cookie = 0;
        receiver.add_DevToolsProtocolEventReceived(&handler, &mut cookie)?;
        for (method, params) in [
            ("Runtime.enable", serde_json::json!({})),
            ("Page.enable", serde_json::json!({})),
            (
                "Runtime.addBinding",
                serde_json::json!({"name":name,"executionContextName":world}),
            ),
            (
                "Page.addScriptToEvaluateOnNewDocument",
                serde_json::json!({"source":script,"worldName":world}),
            ),
        ] {
            core.CallDevToolsProtocolMethod(
                &HSTRING::from(method),
                &HSTRING::from(params.to_string()),
                &CallDevToolsProtocolMethodCompletedHandler::create(Box::new(move |status, _| {
                    if let Err(e) = status {
                        eprintln!("Page setup {method}: {e}");
                    }
                    Ok(())
                })),
            )?;
        }
    }
    Ok(())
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
            (0x25, false, true, false, "Alt+ArrowLeft"),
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
        let event = |s: &str| serde_json::json!({"name":"view","payload":s}).to_string();
        for msg in [
            "activate",
            "storage",
            "address",
            "peek:https://example.org/",
            "playback:[true,false,1,2,true]",
        ] {
            assert_eq!(action(&event(msg), "view").as_deref(), Some(msg));
            assert!(action(&event(msg), "other").is_none());
        }
        for msg in ["close", "newTab", "privateWindow", "inspect", ""] {
            assert!(action(&event(msg), "view").is_none())
        }
        assert!(action(&event(&format!("peek:{}", "x".repeat(MAX_MESSAGE))), "view").is_none());
        assert!(action("bad", "view").is_none());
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
