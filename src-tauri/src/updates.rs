//! Windows only. Compiled into distributions that opt into signed updates.
use serde::Serialize;
use std::{
    io::{Read, Seek, Write},
    path::PathBuf,
    sync::Mutex,
    time::Duration,
};
use tauri::{AppHandle, Manager};
use tauri_plugin_updater::{Update, UpdaterExt};

struct Service {
    preference: PathBuf,
    inner: Mutex<Inner>,
}

#[derive(Default)]
struct Inner {
    automatic: bool,
    checking: bool,
    checked: bool,
    error: Option<&'static str>,
    received: u64,
    total: Option<u64>,
    pending: Option<(Update, std::fs::File)>,
}

#[derive(Serialize)]
pub struct Status {
    received: u64,
    total: Option<u64>,
    automatic: bool,
    checking: bool,
    checked: bool,
    error: Option<&'static str>,
    version: Option<String>,
}

impl Inner {
    fn status(&self) -> Status {
        Status {
            received: self.received,
            total: self.total,
            automatic: self.automatic,
            checking: self.checking,
            checked: self.checked,
            error: self.error,
            version: self
                .pending
                .as_ref()
                .map(|(update, _)| update.version.clone()),
        }
    }
}

pub fn init(app: &AppHandle, root: &std::path::Path) -> tauri::Result<()> {
    if !app.config().plugins.0.contains_key("updater") {
        return Ok(());
    }
    app.plugin(tauri_plugin_updater::Builder::new().build())?;
    let preference = root.join("automatic-updates");
    let automatic = preference.is_file();
    app.manage(Service {
        preference,
        inner: Mutex::new(Inner {
            automatic,
            ..Default::default()
        }),
    });
    {
        let handle = app.clone();
        tauri::async_runtime::spawn(async move {
            if automatic {
                tokio::time::sleep(Duration::from_secs(45)).await;
            } else {
                tokio::time::sleep(Duration::from_secs(86400)).await;
            }
            loop {
                let _ = run(&handle, "background").await;
                tokio::time::sleep(Duration::from_secs(86400)).await;
            }
        });
    }
    Ok(())
}

type Package = (Update, std::fs::File);

async fn prepare(app: &AppHandle) -> Result<Option<Package>, &'static str> {
    let updater = app
        .updater_builder()
        .restart_after_install(false)
        .timeout(Duration::from_secs(90))
        .build()
        .map_err(|_| "The update service is not configured correctly.")?;
    let Some(update) = updater
        .check()
        .await
        .map_err(|_| "Could not check for updates. Check your connection or try again later.")?
    else {
        return Ok(None);
    };
    if update.download_url.scheme() != "https" {
        return Err("The update did not provide a secure download.");
    }
    let bytes = update
        .download(
            |count, total| {
                if let Ok(mut state) = app.state::<Service>().inner.lock() {
                    state.received += count as u64;
                    state.total = total;
                }
            },
            || {},
        )
        .await
        .map_err(|_| "Micro could not download or verify the update. Nothing was installed.")?;
    // Keep verified bytes out of memory while browsing. The plugin verifies
    // the signature again at installation. The OS removes the file on close.
    let mut file =
        tempfile::tempfile().map_err(|_| "Could not create the temporary update file.")?;
    file.write_all(&bytes)
        .map_err(|_| "Could not save the update. Check free disk space.")?;
    Ok(Some((update, file)))
}

async fn run(app: &AppHandle, action: &str) -> Result<Option<Status>, String> {
    let Some(service) = app.try_state::<Service>() else {
        return Ok(None);
    };
    let background = action == "background";
    {
        let mut state = service.inner.lock().map_err(|e| e.to_string())?;
        match action {
            "status" => return Ok(Some(state.status())),
            "enable" | "disable" => {
                let enable = action == "enable";
                if enable != state.automatic {
                    if enable {
                        std::fs::write(&service.preference, b"1")
                    } else {
                        std::fs::remove_file(&service.preference)
                    }
                    .map_err(|_| "Could not save your update preference.")?;
                    state.automatic = enable;
                    if !enable {
                        state.pending = None;
                        state.checked = false;
                        state.error = None;
                    }
                }
                return Ok(Some(state.status()));
            }
            "background" if !state.automatic => return Ok(Some(state.status())),
            "check" | "background" => {}
            _ => return Err("Unknown update action.".into()),
        }
        if state.checking || state.pending.is_some() {
            return Ok(Some(state.status()));
        }
        state.received = 0;
        state.total = None;
        state.checking = true;
        state.error = None;
    }
    let result = prepare(app).await;
    let mut state = service.inner.lock().map_err(|e| e.to_string())?;
    state.checking = false;
    if !background || state.automatic {
        state.checked = true;
        match result {
            Ok(pending) => state.pending = pending,
            Err(error) => state.error = Some(error),
        }
    }
    Ok(Some(state.status()))
}

#[tauri::command]
pub async fn browser_updates(
    webview: tauri::Webview,
    action: String,
) -> Result<Option<Status>, String> {
    if webview.label() != "main" || action == "background" {
        return Err("Only the browser can manage updates.".into());
    }
    let status = run(webview.app_handle(), &action).await?;
    if action == "enable" {
        return run(webview.app_handle(), "background").await;
    }
    Ok(status)
}

pub fn install_on_exit(app: &AppHandle) {
    let Some(service) = app.try_state::<Service>() else {
        return;
    };
    let Some((update, mut file)) = service
        .inner
        .lock()
        .ok()
        .and_then(|mut state| state.pending.take())
    else {
        return;
    };
    let mut bytes = Vec::new();
    if file
        .rewind()
        .and_then(|_| file.read_to_end(&mut bytes))
        .is_err()
        || update.install(bytes).is_err()
    {
        eprintln!("Could not apply the signed Micro update.");
    }
}
