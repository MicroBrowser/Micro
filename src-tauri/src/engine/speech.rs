//! Offline Windows speech only. The shell receives text, never audio.
#[tauri::command]
pub async fn pet_speech(
    webview: tauri::Webview,
    mode: String,
    id: String,
) -> Result<String, String> {
    if webview.label() != "main" && !super::desktop_pet::LABELS.contains(&webview.label()) {
        return Err("Only the browser can use voice search.".into());
    }
    #[cfg(windows)]
    {
        let Some(token) = native::request(&mode, id)? else {
            return Ok(String::new());
        };
        tauri::async_runtime::spawn_blocking(move || native::listen(mode == "wake", token))
            .await
            .map_err(|_| "Local speech recognition stopped unexpectedly.".to_string())?
    }
    #[cfg(not(windows))]
    {
        let _ = (mode, id);
        Err("Voice search requires Windows. You can still type your search.".into())
    }
}

#[cfg(windows)]
mod native {
    use std::{
        sync::{
            Arc, Mutex,
            atomic::{AtomicBool, Ordering},
        },
        time::{Duration, Instant},
    };
    use windows::{
        Win32::{Media::Speech::*, System::Com::*},
        core::{Interface, PCWSTR, PWSTR, w},
    };
    type Token = Arc<AtomicBool>;
    static ACTIVE: Mutex<Option<(String, Token)>> = Mutex::new(None);

    pub fn request(mode: &str, id: String) -> Result<Option<Token>, String> {
        let mut active = ACTIVE.lock().map_err(|_| "Voice control is unavailable.")?;
        if mode == "stop" {
            if active.as_ref().is_some_and(|(key, _)| *key == id) {
                active.take().unwrap().1.store(true, Ordering::Release);
            }
            return Ok(None);
        }
        if !matches!(mode, "dictate" | "wake") {
            return Err("Unknown speech mode.".into());
        }
        let token = Arc::new(AtomicBool::new(false));
        if let Some((_, old)) = active.replace((id, token.clone())) {
            old.store(true, Ordering::Release)
        }
        Ok(Some(token))
    }

    fn setup_error(e: windows::core::Error) -> String {
        if e.code().0 as u32 == 0x80070005 {
            return "Access denied. Allow desktop apps in Windows Settings > Privacy & security > Microphone.".into();
        }
        format!(
            "Local Windows speech recognition is unavailable. Check your speech language pack. {} ({:#010X})",
            e.message(),
            e.code().0
        )
    }

    pub fn listen(wake: bool, stop: Token) -> Result<String, String> {
        // Keep the in-process SAPI engine and all COM interfaces on this thread.
        static DEVICE: Mutex<()> = Mutex::new(());
        let _lock = DEVICE.lock().map_err(|_| "Speech device unavailable.")?;
        if stop.load(Ordering::Acquire) {
            return Ok(String::new());
        }
        struct Apartment;
        impl Drop for Apartment {
            fn drop(&mut self) {
                unsafe { CoUninitialize() }
            }
        }
        unsafe {
            CoInitializeEx(None, COINIT_MULTITHREADED)
                .ok()
                .map_err(setup_error)?;
            let _apartment = Apartment;
            let engine: ISpRecognizer =
                CoCreateInstance(&SpInprocRecognizer, None, CLSCTX_INPROC_SERVER)
                    .map_err(setup_error)?;
            let input: ISpMMSysAudio =
                CoCreateInstance(&SpMMAudioIn, None, CLSCTX_INPROC_SERVER).map_err(setup_error)?;
            let device_error = |e: windows::core::Error| {
                format!(
                    "Cannot open the default microphone. Check the device and Windows microphone permissions. {}",
                    e.message()
                )
            };
            input.SetDeviceId(u32::MAX).map_err(device_error)?;
            engine.SetInput(&input, true).map_err(device_error)?;
            let context = engine.CreateRecoContext().map_err(setup_error)?;
            context.SetNotifyWin32Event().map_err(setup_error)?;
            // SAPI SPFEI includes the two reserved flag bits.
            let mask = (1u64 << SPEI_RECOGNITION.0)
                | (1u64 << SPEI_RESERVED1.0)
                | (1u64 << SPEI_RESERVED2.0);
            context.SetInterest(mask, mask).map_err(setup_error)?;
            let grammar = context.CreateGrammar(1).map_err(setup_error)?;
            if wake {
                let mut rule = SPSTATEHANDLE::default();
                grammar
                    .GetRule(
                        w!("wake"),
                        1,
                        (SPRAF_TopLevel.0 | SPRAF_Dynamic.0) as u32,
                        true,
                        &mut rule,
                    )
                    .map_err(setup_error)?;
                grammar
                    .AddWordTransition(
                        rule,
                        SPSTATEHANDLE::default(),
                        w!("hey micro"),
                        w!(" "),
                        SPWT_LEXICAL,
                        1.,
                        std::ptr::null(),
                    )
                    .map_err(setup_error)?;
                grammar.Commit(0).map_err(setup_error)?;
                grammar
                    .SetRuleState(w!("wake"), std::ptr::null_mut(), SPRS_ACTIVE)
                    .map_err(setup_error)?;
            } else {
                grammar
                    .LoadDictation(PCWSTR::null(), SPLO_STATIC)
                    .map_err(setup_error)?;
                grammar
                    .SetDictationState(SPRS_ACTIVE)
                    .map_err(setup_error)?;
            }
            engine.SetRecoState(SPRST_ACTIVE).map_err(device_error)?;
            // Renew from the shell so a closed or crashed view cannot leave a permanent listener.
            let until = Instant::now() + Duration::from_secs(if wake { 60 } else { 12 });
            while !stop.load(Ordering::Acquire) && Instant::now() < until {
                context.WaitForNotifyEvent(120).map_err(device_error)?;
                let mut event = SPEVENT::default();
                let mut count = 0;
                context
                    .GetEvents(1, &mut event, &mut count)
                    .map_err(setup_error)?;
                if count == 0 {
                    continue;
                }
                if event._bitfield & 0xffff != SPEI_RECOGNITION.0 || event.lParam.0 == 0 {
                    continue;
                }
                // SPEI_RECOGNITION transfers one reference to the result.
                let result = ISpRecoResult::from_raw(event.lParam.0 as *mut _);
                let mut raw = PWSTR::null();
                result
                    .GetText(0, u32::MAX, true, &mut raw, None)
                    .map_err(setup_error)?;
                if raw.is_null() {
                    continue;
                }
                let text = raw.to_string();
                CoTaskMemFree(Some(raw.0.cast()));
                let text = text.map_err(|_| "Unable to read recognized speech.")?;
                if !text.trim().is_empty() {
                    return Ok(text);
                }
            }
            if wake || stop.load(Ordering::Acquire) {
                Ok(String::new())
            } else {
                Err(
                    "No speech recognized. Check your microphone and speech language, then retry."
                        .into(),
                )
            }
        }
    }
}
