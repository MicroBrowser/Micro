//! Standalone Windows HTTP(S) handler. Never bootstrap a second session store.
use tauri::{Url, WebviewUrl, WebviewWindowBuilder};

fn allowed(url: &Url) -> bool {
    super::peek::allowed(url)
        && !matches!(
            url.host_str().unwrap_or_default().trim_end_matches('.'),
            "tauri.localhost" | "asset.localhost" | "ipc.localhost"
        )
}

pub fn run(mut context: tauri::Context<tauri::Wry>, raw: &str) {
    let Ok(url) = Url::parse(raw) else { return };
    if !allowed(&url) {
        return;
    }
    context.config_mut().app.windows.clear();
    // No browser command handler, opener plugin, or browser session writes.
    tauri::Builder::default()
        .setup(move |app| {
            let title = format!("Micro · {}", url.origin().ascii_serialization());
            let storage =
                super::profiles::external_web(app.handle()).map_err(std::io::Error::other)?;
            let builder = WebviewWindowBuilder::new(app, "external", WebviewUrl::External(url))
                .data_directory(storage.directory);
            let builder = match storage.identifier {
                Some(id) => builder.profile_identifier(id),
                None => builder,
            };
            builder
                .scroll_bar_style(tauri::webview::ScrollBarStyle::FluentOverlay)
                .additional_browser_args(super::WEBVIEW_ARGS)
                .title(title)
                .inner_size(580., 700.)
                .min_inner_size(320., 280.)
                .on_navigation(allowed)
                .on_page_load(|window, page| {
                    let _ = window.set_title(&format!(
                        "Micro · {}",
                        page.url().origin().ascii_serialization()
                    ));
                })
                .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny)
                .build()?;
            Ok(())
        })
        .run(context)
        .expect("Open link window");
}

// Register an available handler only. Windows owns the user's HTTP(S) choices.
const WEB_CLASS: &str = if cfg!(feature = "dev-channel") {
    "MicroBrowserDev.Web"
} else {
    "MicroBrowser.Web"
};

#[cfg(windows)]
pub fn register() -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let path = exe.to_str().ok_or("Unsupported installation path")?;
    let system = std::env::var_os("SystemRoot").ok_or("Windows directory unavailable")?;
    let registry = std::path::Path::new(&system).join("System32/reg.exe");
    let reg = |args: &[&str]| -> Result<(), String> {
        let result = std::process::Command::new(&registry)
            .args(args)
            .creation_flags(0x08000000)
            .output()
            .map_err(|e| e.to_string())?;
        if result.status.success() {
            Ok(())
        } else {
            Err("Could not update Windows link registration".into())
        }
    };
    let apps = r"HKCU\Software\RegisteredApplications";
    let name = if cfg!(feature = "dev-channel") {
        "Micro Dev"
    } else {
        "Micro"
    };
    let class = format!(r"HKCU\Software\Classes\{WEB_CLASS}");
    let caps = if cfg!(feature = "dev-channel") {
        r"Software\MicroBrowserDev\Browser\Capabilities"
    } else {
        r"Software\MicroBrowser\Browser\Capabilities"
    };
    let key = format!(r"HKCU\{caps}");
    let put = |key: &str, name: &str, value: &str| {
        reg(&["add", key, "/v", name, "/t", "REG_SZ", "/d", value, "/f"])
    };
    let command = format!(r#""{path}" --open-url "%1""#);
    reg(&[
        "add",
        &format!(r"{class}\shell\open\command"),
        "/ve",
        "/d",
        &command,
        "/f",
    ])?;
    reg(&[
        "add",
        &format!(r"{class}\DefaultIcon"),
        "/ve",
        "/d",
        &format!("{path},0"),
        "/f",
    ])?;
    put(&class, "URL Protocol", "")?;
    put(&class, "FriendlyTypeName", "Micro web link")?;
    put(&key, "ApplicationIcon", &format!("{path},0"))?;
    put(&key, "ApplicationName", name)?;
    put(&key, "ApplicationDescription", "Browse the web with Micro")?;
    for scheme in ["http", "https"] {
        put(&format!(r"{key}\URLAssociations"), scheme, WEB_CLASS)?;
    }
    put(apps, name, caps)
}

#[cfg(windows)]
pub fn is_default() -> bool {
    use windows::Win32::UI::Shell::{ASSOCF_IS_PROTOCOL, ASSOCSTR_PROGID, AssocQueryStringW};
    use windows::core::{PWSTR, w};

    [w!("http"), w!("https")].into_iter().all(|scheme| {
        let mut buffer = [0u16; 256];
        let mut len = buffer.len() as u32;
        // Ask Windows for the effective protocol handler, including user choices.
        let result = unsafe {
            AssocQueryStringW(
                ASSOCF_IS_PROTOCOL,
                ASSOCSTR_PROGID,
                scheme,
                None,
                Some(PWSTR(buffer.as_mut_ptr())),
                &mut len,
            )
        };
        result == windows::core::HRESULT(0)
            && buffer
                .get(..(len as usize).saturating_sub(1))
                .is_some_and(|value| {
                    String::from_utf16_lossy(value).eq_ignore_ascii_case(WEB_CLASS)
                })
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_public_web_schemes() {
        for raw in [
            "file:///C:/data",
            "javascript:1",
            "https://tauri.localhost/",
            "http://micro.internal./",
            "https://user@example.org/",
        ] {
            assert!(!allowed(&Url::parse(raw).unwrap()));
        }
        assert!(allowed(
            &Url::parse("https://example.org/search?q=red%20blue").unwrap()
        ));
    }
}

/// The login preference belongs to this installation and Windows user.
#[cfg(windows)]
pub fn login_start(enabled: Option<bool>) -> Result<bool, String> {
    use winreg::{
        RegKey,
        enums::{HKEY_CURRENT_USER, KEY_READ, KEY_SET_VALUE},
    };
    let path = r"Software\Microsoft\Windows\CurrentVersion\Run";
    let root = RegKey::predef(HKEY_CURRENT_USER);
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let command = format!("\"{}\"", exe.display());
    let key = match root.open_subkey_with_flags(
        path,
        KEY_READ | if enabled.is_some() { KEY_SET_VALUE } else { 0 },
    ) {
        Ok(key) => key,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound && enabled == Some(true) => {
            root.create_subkey(path).map_err(|e| e.to_string())?.0
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(false),
        Err(e) => return Err(e.to_string()),
    };
    let name = if cfg!(feature = "dev-channel") {
        "MicroBrowserDev"
    } else {
        "MicroBrowser"
    };
    let active = match key.get_value::<String, _>(name) {
        Ok(value) => value == command,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => false,
        Err(e) => return Err(e.to_string()),
    };
    match enabled {
        Some(true) if !active => {
            if command.encode_utf16().count() > 260 {
                return Err("Installation path is too long for Windows startup.".into());
            }
            key.set_value(name, &command).map_err(|e| e.to_string())?
        }
        Some(false) if active => key.delete_value(name).map_err(|e| e.to_string())?,
        _ => {}
    }
    Ok(enabled.unwrap_or(active))
}
