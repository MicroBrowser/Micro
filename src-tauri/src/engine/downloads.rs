use super::ShellEmitter;
use serde::{Deserialize, Serialize};
use std::{
    fs,
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::{AppHandle, Manager, webview::DownloadEvent};
use tauri_plugin_opener::OpenerExt;

#[derive(Serialize, Deserialize, Clone)]
struct Entry {
    #[serde(default)]
    time: u64,
    path: PathBuf,
    status: String,
    #[serde(skip)]
    source: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    link: Option<String>,
}

#[derive(Default, Serialize, Deserialize, Clone)]
pub struct Downloads {
    separate: bool,
    #[serde(default)]
    folder: Option<PathBuf>,
    #[serde(default)]
    capture_folder: Option<PathBuf>,
    #[serde(default)]
    ask: bool,
    entries: Vec<Entry>,
}

pub struct Store(Mutex<Downloads>, PathBuf);

pub fn init(directory: &Path) -> Result<Store, String> {
    let mut data: Downloads = match fs::read(directory.join("downloads.json")) {
        Ok(bytes) => serde_json::from_slice(&bytes).map_err(|e| e.to_string())?,
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => Downloads::default(),
        Err(err) => return Err(err.to_string()),
    };
    for entry in &mut data.entries {
        if entry.status == "Downloading" {
            entry.status = "Interrupted".into();
        }
    }
    Ok(Store(Mutex::new(data), directory.join("downloads.json")))
}

fn directory(app: &AppHandle, data: &Downloads) -> Result<PathBuf, String> {
    if let Some(folder) = &data.folder {
        return folder
            .is_dir()
            .then(|| folder.clone())
            .ok_or_else(|| "Choose an available download folder.".into());
    }
    let mut dir = app.path().download_dir().map_err(|e| e.to_string())?;
    if data.separate {
        dir.push("Micro");
    }
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn destination(dir: &Path, suggested: &Path, entries: &[Entry]) -> Option<PathBuf> {
    let name = suggested.file_name()?.to_str()?;
    if name.contains(':') || name.ends_with(['.', ' ']) {
        return None;
    }
    let stem = suggested.file_stem()?.to_string_lossy();
    let ext = suggested
        .extension()
        .map(|x| format!(".{}", x.to_string_lossy()))
        .unwrap_or_default();
    for n in 0..1000 {
        let path = if n == 0 {
            dir.join(name)
        } else {
            dir.join(format!("{stem} ({n}){ext}"))
        };
        if matches!(fs::symlink_metadata(&path),Err(e) if e.kind()==std::io::ErrorKind::NotFound)
            && !entries
                .iter()
                .any(|e| e.status == "Downloading" && e.path == path)
        {
            return Some(path);
        }
    }
    None
}

fn save(app: &AppHandle, store: &Store, data: &Downloads) -> Result<(), String> {
    let path = &store.1;
    let tmp = path.with_extension("tmp");
    fs::write(&tmp, serde_json::to_vec(data).map_err(|e| e.to_string())?)
        .map_err(|e| e.to_string())?;
    fs::rename(tmp, path).map_err(|e| e.to_string())?;
    if std::ptr::eq(store, super::runtime_profile::scope(app).downloads.as_ref()) {
        let _ = app.emit_shell("downloads-changed", data);
    }
    Ok(())
}

#[cfg(windows)]
pub fn capture(shell: tauri::Webview, image: String, choose: bool) -> Result<String, String> {
    use base64::{Engine, engine::general_purpose::STANDARD};
    use std::io::Write;
    if shell.label() != "main" || image.len() > 64 * 1024 * 1024 {
        return Err("Invalid capture".into());
    }
    let bytes = STANDARD.decode(image).map_err(|e| e.to_string())?;
    if !bytes.starts_with(&[0xff, 0xd8, 0xff]) {
        return Err("Expected a JPEG capture".into());
    }
    let app = shell.app_handle();
    let state = super::runtime_profile::scope(app).downloads.clone();
    let saved = state
        .0
        .lock()
        .map_err(|e| e.to_string())?
        .capture_folder
        .clone();
    let folder = match saved.filter(|p| !choose && p.is_dir()) {
        Some(path) => path,
        None => {
            let Some(path) = rfd::FileDialog::new()
                .set_title("Choose a folder for this and future page captures")
                .pick_folder()
            else {
                return Ok(String::new());
            };
            path
        }
    };
    if !std::sync::Arc::ptr_eq(&state, &super::runtime_profile::scope(app).downloads) {
        return Err("Profile changed".into());
    }
    let mut data = state.0.lock().map_err(|e| e.to_string())?;
    let time = super::recent::now();
    let name = format!("Micro-{time}.jpg");
    let path = folder.join(&name);
    fs::File::create_new(&path)
        .and_then(|mut file| file.write_all(&bytes))
        .map_err(|e| e.to_string())?;
    data.capture_folder = Some(folder.clone());
    data.entries.insert(
        0,
        Entry {
            time,
            path,
            status: "Completed".into(),
            source: String::new(),
            link: None,
        },
    );
    save(app, &state, &data)?;
    Ok(format!("Saved {name} to {}", folder.display()))
}

pub fn event(
    state: &std::sync::Arc<Store>,
    page: tauri::Webview,
    event: DownloadEvent<'_>,
) -> bool {
    let app = page.app_handle();
    if !std::sync::Arc::ptr_eq(state, &super::runtime_profile::scope(app).downloads) {
        return false;
    }
    let Ok(mut data) = state.0.lock() else {
        return false;
    };
    match event {
        DownloadEvent::Requested {
            url,
            destination: target,
        } => {
            let Ok(dir) = directory(app, &data) else {
                return false;
            };
            let Some(path) = destination(&dir, target, &data.entries) else {
                return false;
            };
            #[cfg(windows)]
            let path = if data.ask {
                drop(data);
                let Some(chosen) = rfd::FileDialog::new()
                    .set_directory(dir)
                    .set_file_name(path.file_name().unwrap_or_default().to_string_lossy())
                    .save_file()
                else {
                    return false;
                };
                let Ok(guard) = state.0.lock() else {
                    return false;
                };
                data = guard;
                if data
                    .entries
                    .iter()
                    .any(|e| e.status == "Downloading" && e.path == chosen)
                {
                    return false;
                }
                chosen
            } else {
                path
            };
            *target = path.clone();
            data.entries.insert(
                0,
                Entry {
                    time: super::recent::now(),
                    path,
                    status: "Downloading".into(),
                    source: url.to_string(),
                    link: (matches!(url.scheme(), "http" | "https")
                        && url.username().is_empty()
                        && url.password().is_none()
                        && url.as_str().len() <= 8192)
                        .then(|| url.to_string()),
                },
            );
        }
        DownloadEvent::Finished { url, path, success } => {
            if let Some(entry) = data.entries.iter_mut().find(|e| {
                e.status == "Downloading"
                    && path
                        .as_ref()
                        .map_or_else(|| e.source == url.as_str(), |p| p == &e.path)
            }) {
                entry.status = if success { "Completed" } else { "Failed" }.into();
                entry.source.clear();
                let _ = app.emit_shell(
                    "download-result",
                    (
                        entry.path.file_name().unwrap_or_default().to_string_lossy(),
                        success,
                    ),
                );
            }
        }
        _ => return true,
    }
    if let Err(e) = save(app, state, &data) {
        eprintln!("Download list: {e}");
    }
    true
}

pub fn manage(
    app: &AppHandle,
    action: String,
    index: Option<usize>,
    expected: Option<String>,
) -> Result<Downloads, String> {
    let state = super::runtime_profile::scope(app).downloads.clone();
    let mut data = state.0.lock().map_err(|e| e.to_string())?;
    if let Some(path) = expected {
        if index
            .and_then(|i| data.entries.get(i))
            .is_none_or(|item| item.path != Path::new(&path))
        {
            return Err("The download list changed. Try again.".into());
        }
    }
    match action.as_str() {
        "list" => return Ok(data.clone()),
        "folder" => {
            let path = directory(app, &data)?;
            app.opener()
                .open_path(path.to_string_lossy(), None::<&str>)
                .map_err(|e| e.to_string())?;
            return Ok(data.clone());
        }
        "show" => {
            let entry = data
                .entries
                .get(index.ok_or("Missing index")?)
                .ok_or("Unknown download")?;
            app.opener()
                .reveal_item_in_dir(&entry.path)
                .map_err(|e| e.to_string())?;
            return Ok(data.clone());
        }
        "remove" => {
            let i = index.ok_or("Missing index")?;
            if data
                .entries
                .get(i)
                .is_none_or(|e| e.status == "Downloading")
            {
                return Err("Download unavailable".into());
            }
            data.entries.remove(i);
        }
        "clear" => data.entries.retain(|e| e.status == "Downloading"),
        "separate" => data.separate = true,
        "default" => {
            data.separate = false;
            data.folder = None;
        }
        #[cfg(windows)]
        "choose" => {
            drop(data);
            let selected = rfd::FileDialog::new().pick_folder();
            data = state.0.lock().map_err(|e| e.to_string())?;
            if let Some(path) = selected {
                data.folder = Some(path);
                data.separate = false;
            }
        }
        "ask" => data.ask = true,
        "automatic" => data.ask = false,
        _ => return Err("Unknown action".into()),
    }
    save(app, &state, &data)?;
    Ok(data.clone())
}

pub fn busy(app: &AppHandle) -> bool {
    super::runtime_profile::scope(app)
        .downloads
        .clone()
        .0
        .lock()
        .map_or(true, |d| {
            d.entries.iter().any(|e| e.status == "Downloading")
        })
}

#[cfg(windows)]
pub fn watch(
    core: &webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2,
    app: &AppHandle,
) -> windows::core::Result<()> {
    use std::time::{Duration, Instant};
    use webview2_com::{
        BytesReceivedChangedEventHandler, DownloadStartingEventHandler,
        Microsoft::Web::WebView2::Win32::ICoreWebView2_4, take_pwstr,
    };
    use windows::core::{Interface, PWSTR};
    let owner = app.clone();
    let scope = std::sync::Arc::downgrade(&super::runtime_profile::scope(app).downloads);
    unsafe {
        core.cast::<ICoreWebView2_4>()?.add_DownloadStarting(
            &DownloadStartingEventHandler::create(Box::new(move |_, args| {
                let Some(args) = args else { return Ok(()) };
                let operation = args.DownloadOperation()?;
                let owner = owner.clone();
                let scope = scope.clone();
                let mut last: Option<Instant> = None;
                operation.add_BytesReceivedChanged(
                    &BytesReceivedChangedEventHandler::create(Box::new(move |op, _| {
                        if last.is_some_and(|t| t.elapsed() < Duration::from_millis(250)) {
                            return Ok(());
                        }
                        last = Some(Instant::now());
                        let (Some(op), Some(store)) = (op, scope.upgrade()) else {
                            return Ok(());
                        };
                        if !std::sync::Arc::ptr_eq(
                            &store,
                            &super::runtime_profile::scope(&owner).downloads,
                        ) {
                            return Ok(());
                        }
                        let (mut path, mut received, mut total) = (PWSTR::null(), 0, -1);
                        op.ResultFilePath(&mut path)?;
                        let path = PathBuf::from(take_pwstr(path));
                        op.BytesReceived(&mut received)?;
                        let _ = op.TotalBytesToReceive(&mut total);
                        if let Ok(data) = store.0.try_lock() {
                            if let Some(entry) = data
                                .entries
                                .iter()
                                .find(|e| e.status == "Downloading" && e.path == path)
                            {
                                let _ = owner.emit_shell(
                                    "download-progress",
                                    (&entry.path, entry.time, received, total),
                                );
                            }
                        }
                        Ok(())
                    })),
                    &mut 0,
                )?;
                Ok(())
            })),
            &mut 0,
        )
    }
}
