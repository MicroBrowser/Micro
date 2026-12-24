//! One active profile, with an optional hidden player from a previous profile.
use serde::{Deserialize, Serialize};
use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::{AppHandle, Manager};
use uuid::Uuid;

pub mod backup;

const AVATAR_ICONS: &[&str] = &["person", "briefcase", "book", "globe", "leaf", "star"];

const ORIGINAL: &str = "personal";

#[derive(Clone, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Avatar {
    Icon { name: String },
    Photo { image: String },
}

impl Avatar {
    fn valid(&self) -> bool {
        match self {
            Self::Icon { name } => AVATAR_ICONS.contains(&name.as_str()),
            Self::Photo { image } => {
                use base64::{Engine, engine::general_purpose::STANDARD};
                image.len() <= 32_768
                    && image
                        .strip_prefix("data:image/jpeg;base64,")
                        .and_then(|data| STANDARD.decode(data).ok())
                        .is_some_and(|bytes| {
                            bytes.starts_with(&[0xff, 0xd8]) && bytes.ends_with(&[0xff, 0xd9])
                        })
            }
        }
    }
}

#[derive(Clone, Serialize, Deserialize)]
pub struct ShellData {
    settings: String,
    tasks: String,
}

impl ShellData {
    fn valid(&self) -> bool {
        self.settings.len().saturating_add(self.tasks.len()) <= 5 * 1024 * 1024
            && serde_json::from_str::<serde_json::Value>(&self.settings)
                .is_ok_and(|value| value.is_object())
            && serde_json::from_str::<serde_json::Value>(&self.tasks)
                .is_ok_and(|value| value["tasks"].is_array() && value["lists"].is_array())
    }
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Profile {
    id: String,
    name: String,
    color: u8,
    #[serde(default)]
    avatar: Option<Avatar>,
    #[serde(default)]
    named_storage: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pending_shell_data: Option<ShellData>,
    #[serde(default)]
    fresh_shell: bool,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Roster {
    #[serde(default, rename = "setupOffered")]
    setup_offered: bool,
    pub active: String,
    #[serde(default, rename = "canMigrate")]
    can_migrate: bool,
    #[serde(default, rename = "migrationPending")]
    migration_pending: bool,
    #[serde(default)]
    startup: Option<String>,
    profiles: Vec<Profile>,
    #[serde(default)]
    pub preferences: Option<serde_json::Value>,
    #[serde(default)]
    resume: bool,
}

impl Default for Roster {
    fn default() -> Self {
        Self {
            setup_offered: false,
            active: ORIGINAL.into(),
            can_migrate: false,
            migration_pending: false,
            startup: None,
            profiles: vec![Profile {
                id: ORIGINAL.into(),
                name: "Personal".into(),
                color: 0,
                avatar: None,
                named_storage: false,
                pending_shell_data: None,
                fresh_shell: false,
            }],
            preferences: None,
            resume: false,
        }
    }
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Action {
    List,
    Migrate {
        id: String,
        data: ShellData,
    },
    FinishMigration {
        id: String,
    },
    Create {
        name: String,
        color: u8,
        #[serde(default)]
        avatar: Option<Avatar>,
    },
    Edit {
        id: String,
        name: String,
        color: u8,
        #[serde(default)]
        avatar: Option<Avatar>,
    },
    #[serde(rename = "setStartup")]
    SetStartup {
        id: Option<String>,
    },
    Delete {
        id: String,
    },
    Switch {
        id: String,
        preferences: serde_json::Value,
    },
}

pub struct Profiles {
    registry: PathBuf,
    root: PathBuf,
    state: Mutex<Roster>,
    pub data: PathBuf,
    web: WebStorage,
    pub resume: std::sync::atomic::AtomicBool,
    pub(super) operation: Mutex<()>,
    shell_owner: Mutex<String>,
}

#[derive(Clone)]
pub struct WebStorage {
    pub directory: PathBuf,
    pub identifier: Option<[u8; 16]>,
}

// WebView2 objects belong to the shell's UI thread. Other threads, private
// pages and legacy directories fall back to Wry's normal environment creation.
#[cfg(windows)]
type Environment = webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Environment;

#[cfg(windows)]
thread_local! {
    static SHELL_ENVIRONMENT: std::cell::RefCell<Option<(PathBuf, Environment)>> =
        const { std::cell::RefCell::new(None) };
}

#[cfg(windows)]
pub(super) fn page_environment(directory: &Path, private: bool) -> Option<Environment> {
    if private {
        return None;
    }
    SHELL_ENVIRONMENT.with_borrow(|entry| {
        let (owner, environment) = entry.as_ref()?;
        (owner == directory).then(|| environment.clone())
    })
}

#[cfg(windows)]
pub fn release_environment() {
    SHELL_ENVIRONMENT.take();
}

fn web_storage(local: &Path, id: &str, named_storage: bool) -> Result<WebStorage, String> {
    if id == ORIGINAL {
        return Ok(WebStorage {
            directory: local.into(),
            identifier: None,
        });
    }
    let profile = Uuid::parse_str(id).map_err(|_| "Invalid profile identifier")?;
    if std::env::var_os("WEBVIEW2_USER_DATA_FOLDER").is_some() {
        return Err("A WebView2 directory override prevents profile isolation.".into());
    }
    let legacy = local.join("MicroProfiles").join(id).join("webview");
    // Preserve old WebView2 environments intact. The runtime API creates named
    // profiles but has no full-data import between environments.
    if !cfg!(windows) || (!named_storage && legacy.try_exists().map_err(|e| e.to_string())?) {
        return Ok(WebStorage {
            directory: legacy,
            identifier: None,
        });
    }
    Ok(WebStorage {
        directory: local.into(),
        identifier: Some(*profile.as_bytes()),
    })
}

impl WebStorage {
    #[cfg(windows)]
    fn verify_runtime(&self) -> Result<(), String> {
        if self.identifier.is_some() {
            let version = tauri::webview_version().map_err(|e| e.to_string())?;
            if version
                .split('.')
                .next()
                .and_then(|v| v.parse::<u32>().ok())
                .unwrap_or(0)
                < 101
            {
                return Err("Update Microsoft Edge WebView2 before opening this profile.".into());
            }
        }
        Ok(())
    }
}

fn valid_id(id: &str) -> bool {
    id == ORIGINAL || Uuid::parse_str(id).is_ok_and(|uuid| uuid.to_string() == id)
}

fn read(path: &Path) -> Result<Roster, String> {
    let bytes = match fs::read(path) {
        Ok(bytes) => bytes,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Roster::default()),
        Err(e) => return Err(e.to_string()),
    };
    let mut roster: Roster = serde_json::from_slice(&bytes).map_err(|e| e.to_string())?;
    if !roster.profiles.iter().any(|p| p.id == roster.active)
        || roster.profiles.iter().any(|p| !valid_id(&p.id))
    {
        return Err("Invalid profile registry".into());
    }
    if roster
        .startup
        .as_ref()
        .is_some_and(|id| !roster.profiles.iter().any(|profile| &profile.id == id))
    {
        roster.startup = None;
    }
    Ok(roster)
}

fn save(path: &Path, value: &impl Serialize) -> Result<(), String> {
    let mut file =
        tempfile::NamedTempFile::new_in(path.parent().unwrap()).map_err(|e| e.to_string())?;
    file.write_all(&serde_json::to_vec(value).map_err(|e| e.to_string())?)
        .map_err(|e| e.to_string())?;
    file.as_file().sync_all().map_err(|e| e.to_string())?;
    file.persist(path).map_err(|e| e.to_string())?;
    Ok(())
}

impl Profiles {
    pub fn open(original: PathBuf, local: PathBuf) -> Result<Self, String> {
        fs::create_dir_all(&original).map_err(|e| e.to_string())?;
        let registry = original.join("profiles.json");
        let mut roster = read(&registry)?;
        let resume = std::mem::take(&mut roster.resume);
        let mut persist = resume;
        if !resume {
            if let Some(startup) = &roster.startup {
                persist = roster.active != *startup;
                roster.active.clone_from(startup);
            }
        }
        let root = local.join("MicroProfiles");
        let web = roster.storage(&local, &roster.active)?;
        #[cfg(windows)]
        web.verify_runtime()?;
        let data = if roster.active == ORIGINAL {
            original
        } else {
            root.join(&roster.active).join("data")
        };
        if persist {
            save(&registry, &roster)?;
        }
        Ok(Self {
            registry,
            root,
            state: Mutex::new(roster),
            data,
            web,
            resume: std::sync::atomic::AtomicBool::new(resume),
            operation: Mutex::new(()),
            shell_owner: Mutex::new(ORIGINAL.into()),
        })
    }

    fn apply(
        &self,
        action: Action,
        remove_native: impl FnOnce([u8; 16]) -> Result<(), String>,
    ) -> Result<Roster, String> {
        let mut current = self.state.lock().map_err(|e| e.to_string())?;
        if current.resume {
            return Err("Profile switch in progress".into());
        }
        let mut next = current.clone();
        match action {
            Action::List => {
                next.resume = self.resume.load(std::sync::atomic::Ordering::Acquire);
                return Ok(self.for_ui(next));
            }
            Action::Migrate { id, data } => {
                if !self.can_migrate(&id)
                    || id != current.active
                    || !data.valid()
                    || current
                        .profiles
                        .iter()
                        .any(|profile| profile.id == id && profile.named_storage)
                {
                    return Err("Micro could not prepare this profile for migration.".into());
                }
                #[cfg(windows)]
                web_storage(self.root.parent().ok_or("Missing profile root")?, &id, true)?
                    .verify_runtime()?;
                let profile = next
                    .profiles
                    .iter_mut()
                    .find(|item| item.id == id)
                    .ok_or("Unknown profile")?;
                profile.named_storage = true;
                profile.pending_shell_data = Some(data);
                next.preferences = None;
                next.resume = true;
            }
            Action::FinishMigration { id } => {
                if id != current.active {
                    return Err("The active profile changed during migration.".into());
                }
                let profile = next
                    .profiles
                    .iter_mut()
                    .find(|item| item.id == id)
                    .ok_or("Unknown profile")?;
                profile.pending_shell_data = None;
            }
            Action::Create {
                name,
                color,
                avatar,
            } => next.upsert(None, name, color, avatar)?,
            Action::Edit {
                id,
                name,
                color,
                avatar,
            } => next.upsert(Some(id), name, color, avatar)?,
            Action::SetStartup { id } => {
                if id
                    .as_ref()
                    .is_some_and(|id| !next.profiles.iter().any(|p| &p.id == id))
                {
                    return Err("Choose an existing profile.".into());
                }
                #[cfg(windows)]
                if let Some(id) = &id {
                    next.storage(self.root.parent().ok_or("Missing profile root")?, id)?
                        .verify_runtime()?;
                }
                next.startup = id;
            }
            Action::Switch { id, preferences } => {
                if id == current.active || !next.profiles.iter().any(|p| p.id == id) {
                    return Err("Choose a different profile.".into());
                }
                if std::env::var_os("WEBVIEW2_USER_DATA_FOLDER").is_some() {
                    return Err("A WebView2 directory override prevents profile switching.".into());
                }
                #[cfg(windows)]
                next.storage(self.root.parent().ok_or("Missing profile root")?, &id)?
                    .verify_runtime()?;
                next.active = id;
                next.resume = true;
                // Only browser-wide options can cross the profile boundary.
                let mut shared = serde_json::Map::new();
                for key in ["language", "shortcuts"] {
                    if let Some(value) = preferences.get(key) {
                        shared.insert(key.to_string(), value.clone());
                    }
                }
                if let Some(sleep) = preferences.get("sleep").and_then(|v| v.as_object()) {
                    let mut options = sleep.clone();
                    options.retain(|key, _| {
                        matches!(key.as_str(), "enabled" | "minutes" | "preference")
                    });
                    shared.insert("sleep".into(), options.into());
                }
                next.preferences = Some(shared.into());
            }
            Action::Delete { id } => {
                if id == ORIGINAL
                    || id == current.active
                    || !next.profiles.iter().any(|p| p.id == id)
                {
                    return Err("Switch away from this profile before deleting it. The original profile is protected.".into());
                }
                let local = self.root.parent().ok_or("Missing profile root")?;
                if let Some(identifier) = next.storage(local, &id)?.identifier {
                    remove_native(identifier)?;
                }
                let dir = self.root.join(&id);
                if dir.try_exists().map_err(|e| e.to_string())? {
                    let canonical = dir.canonicalize().map_err(|e| e.to_string())?;
                    if canonical.parent()
                        != Some(&self.root.canonicalize().map_err(|e| e.to_string())?)
                        || canonical.file_name() != Some(std::ffi::OsStr::new(&id))
                    {
                        return Err("Unexpected profile location".into());
                    }
                    fs::remove_dir_all(&canonical)
                        .map_err(|_| "Close windows using this profile and retry deletion.")?;
                }
                next.profiles.retain(|p| p.id != id);
                if next.startup.as_ref() == Some(&id) {
                    next.startup = None;
                }
            }
        }
        save(&self.registry, &next)?;
        *current = next.clone();
        Ok(self.for_ui(next))
    }

    fn can_migrate(&self, id: &str) -> bool {
        cfg!(windows) && id != ORIGINAL && self.root.join(id).join("webview").is_dir()
    }

    fn for_ui(&self, mut roster: Roster) -> Roster {
        roster.can_migrate = self.can_migrate(&roster.active)
            && roster
                .profiles
                .iter()
                .find(|profile| profile.id == roster.active)
                .is_some_and(|profile| !profile.named_storage);
        for profile in &mut roster.profiles {
            if profile.id == roster.active {
                roster.migration_pending = profile.pending_shell_data.is_some();
            }
            profile.pending_shell_data = None;
        }
        roster
    }
}

impl Roster {
    fn storage(&self, local: &Path, id: &str) -> Result<WebStorage, String> {
        let profile = self
            .profiles
            .iter()
            .find(|profile| profile.id == id)
            .ok_or("Unknown profile")?;
        web_storage(local, id, profile.named_storage)
    }

    fn upsert(
        &mut self,
        id: Option<String>,
        name: String,
        color: u8,
        avatar: Option<Avatar>,
    ) -> Result<(), String> {
        if avatar.as_ref().is_some_and(|avatar| !avatar.valid()) {
            return Err("Choose a supported profile icon or a small JPEG photo.".into());
        }
        let name = name.trim();
        if name.is_empty()
            || name.chars().count() > 40
            || name.chars().any(char::is_control)
            || color >= 8
        {
            return Err("Use a profile name of 1 to 40 characters and a valid color.".into());
        }
        if self
            .profiles
            .iter()
            .any(|p| Some(&p.id) != id.as_ref() && p.name.to_lowercase() == name.to_lowercase())
        {
            return Err("That profile name is already in use.".into());
        }
        if let Some(id) = id {
            let profile = self
                .profiles
                .iter_mut()
                .find(|p| p.id == id)
                .ok_or("Unknown profile")?;
            profile.name = name.into();
            profile.color = color;
            profile.avatar = avatar;
        } else {
            self.profiles.push(Profile {
                id: Uuid::new_v4().to_string(),
                name: name.into(),
                color,
                avatar,
                named_storage: false,
                pending_shell_data: None,
                fresh_shell: true,
            });
        }
        Ok(())
    }
}

pub fn active_web(app: &AppHandle) -> Result<WebStorage, String> {
    if let Some(scope) = super::runtime_profile::try_scope(app) {
        if let Some(web) = &scope.web {
            return Ok(web.clone());
        }
    }
    if let Some(profiles) = app.try_state::<Profiles>() {
        return Ok(profiles.web.clone());
    }
    if let Some(private) = app.try_state::<super::launch::PrivateDirectory>() {
        return Ok(WebStorage {
            directory: private.0.join("webview"),
            identifier: None,
        });
    }
    Ok(WebStorage {
        directory: app.path().app_local_data_dir().map_err(|e| e.to_string())?,
        identifier: None,
    })
}

#[cfg(windows)]
fn delete_native_profile(
    app: &AppHandle,
    directory: &Path,
    identifier: [u8; 16],
) -> Result<(), String> {
    use webview2_com::{
        Microsoft::Web::WebView2::Win32::{ICoreWebView2_13, ICoreWebView2Profile8},
        take_pwstr,
    };
    use windows_core::Interface;

    // The shared runtime can keep profile files open after the last view closes.
    // Ask WebView2 to delete its own profile when the browser process releases it.
    let uuid = Uuid::from_bytes(identifier).simple().to_string();
    let webview = tauri::WebviewWindowBuilder::new(
        app,
        format!("delete-profile-{uuid}"),
        tauri::WebviewUrl::External("about:blank".parse().unwrap()),
    )
    .visible(false)
    .focused(false)
    .data_directory(directory.to_path_buf())
    .profile_identifier(identifier)
    .scroll_bar_style(tauri::webview::ScrollBarStyle::FluentOverlay)
    .additional_browser_args(super::WEBVIEW_ARGS)
    .on_navigation(|url| url.as_str() == "about:blank")
    .build()
    .map_err(|error| error.to_string())?;

    let (send, receive) = std::sync::mpsc::sync_channel(1);
    let operation = webview.with_webview(move |native| {
        let result = (|| -> Result<(), String> {
            let profile = unsafe {
                native
                    .controller()
                    .CoreWebView2()
                    .and_then(|core| core.cast::<ICoreWebView2_13>())
                    .and_then(|core| core.Profile())
            }
            .map_err(|error| error.to_string())?;
            let mut name = windows_core::PWSTR::null();
            unsafe { profile.ProfileName(&mut name) }.map_err(|error| error.to_string())?;
            if take_pwstr(name) != uuid {
                return Err(
                    "WebView2 opened an unexpected profile. No browsing data was deleted."
                        .to_string(),
                );
            }
            unsafe {
                profile
                    .cast::<ICoreWebView2Profile8>()
                    .and_then(|profile| profile.Delete())
            }
            .map_err(|error| error.to_string())?;
            Ok(())
        })();
        let _ = send.send(result);
    });
    let result = operation.map_err(|error| error.to_string()).and_then(|()| {
        receive
            .recv_timeout(std::time::Duration::from_secs(10))
            .map_err(|error| error.to_string())?
    });
    let _ = webview.destroy();
    result
}

#[derive(Clone, Serialize)]
pub struct ShellProfile {
    #[serde(rename = "offerSetup")]
    offer_setup: bool,
    id: String,
    data: Option<ShellData>,
}

fn shell_profile(data_dir: &Path, profile: &Profile) -> Result<ShellProfile, String> {
    let data = match fs::read(data_dir.join("shell-data.json")) {
        Ok(bytes) => Some(serde_json::from_slice::<ShellData>(&bytes).map_err(|e| e.to_string())?),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            profile.pending_shell_data.clone().or_else(|| {
                (profile.fresh_shell
                    && !data_dir
                        .parent()
                        .is_some_and(|root| root.join("webview").is_dir()))
                .then(|| ShellData {
                    settings: "{}".into(),
                    tasks: r#"{"tasks":[],"lists":[]}"#.into(),
                })
            })
        }
        Err(error) => return Err(error.to_string()),
    };
    Ok(ShellProfile {
        offer_setup: false,
        id: profile.id.clone(),
        data,
    })
}

// Setup and its optional tour are offered once across all local profiles.
// Explicit replay from Help does not consume or reset this flag.
fn claim_setup(registry: &Path, roster: &mut Roster) -> Result<bool, String> {
    if roster.setup_offered {
        return Ok(false);
    }
    roster.setup_offered = true;
    if let Err(error) = save(registry, roster) {
        roster.setup_offered = false;
        return Err(error.to_string());
    }
    Ok(true)
}

pub fn shell_data(
    app: &AppHandle,
    write: Option<(String, ShellData)>,
) -> Result<Option<ShellProfile>, String> {
    let Some(profiles) = app.try_state::<Profiles>() else {
        return Ok(None);
    };
    let _operation = profiles.operation.lock().map_err(|e| e.to_string())?;
    let mut roster = profiles.state.lock().map_err(|e| e.to_string())?;
    let profile = roster
        .profiles
        .iter()
        .find(|p| p.id == roster.active)
        .ok_or("Missing profile")?;
    let scope = super::runtime_profile::scope(app);
    if let Some((id, data)) = write {
        if id != profile.id || roster.resume {
            return Err("The active profile changed.".into());
        }
        if !data.valid() {
            return Err("Invalid browser settings or tasks.".into());
        }
        save(&scope.data.join("shell-data.json"), &data)?;
        return Ok(None);
    }
    let mut shell = shell_profile(&scope.data, profile)?;
    if let (Some(_), Some(data)) = (&profile.pending_shell_data, &shell.data) {
        let path = scope.data.join("shell-data.json");
        if !path.try_exists().map_err(|e| e.to_string())? {
            save(&path, data)?;
        }
    }
    if !roster.setup_offered {
        let fresh = shell.id == ORIGINAL
            && shell
                .data
                .as_ref()
                .is_none_or(|data| data.settings.trim() == "{}");
        match claim_setup(&profiles.registry, &mut roster) {
            Ok(first) => shell.offer_setup = first && fresh,
            Err(error) => eprintln!("Could not save setup state: {error}"),
        }
    }
    Ok(Some(shell))
}

pub fn checked_scope(
    app: &AppHandle,
    expected: Option<&str>,
) -> Result<std::sync::Arc<super::runtime_profile::Scope>, String> {
    if let (Some(expected), Some(profiles)) = (expected, app.try_state::<Profiles>()) {
        let _operation = profiles.operation.lock().map_err(|e| e.to_string())?;
        let roster = profiles.state.lock().map_err(|e| e.to_string())?;
        if roster.active != expected || roster.resume {
            return Err("The active profile changed.".into());
        }
        return Ok(super::runtime_profile::scope(app));
    }
    Ok(super::runtime_profile::scope(app))
}

fn prepare_switch(profiles: &Profiles, id: &str) -> Result<super::runtime_profile::Scope, String> {
    let roster = profiles.state.lock().map_err(|error| error.to_string())?;
    if id == roster.active {
        return Err("Choose a different profile.".into());
    }
    let local = profiles.root.parent().ok_or("Missing profile root")?;
    let web = roster.storage(local, id)?;
    #[cfg(windows)]
    web.verify_runtime()?;
    let data = if id == ORIGINAL {
        profiles
            .registry
            .parent()
            .ok_or("Missing registry root")?
            .into()
    } else {
        profiles.root.join(id).join("data")
    };
    let browser = super::BrowserStore::open_resuming(data.join("browser-session.json"), true)?;
    super::runtime_profile::Scope::open(data, browser, Some(web))
}

fn needs_shell_replacement(profiles: &Profiles, shell: &ShellProfile) -> Result<bool, String> {
    let owner = profiles.shell_owner.lock().map_err(|e| e.to_string())?;
    Ok(shell.data.is_none() || *owner != ORIGINAL)
}

fn switch_in_window(
    app: &AppHandle,
    profiles: &Profiles,
    next: super::runtime_profile::Scope,
    shell: ShellProfile,
    from: String,
    target: &str,
) -> Result<(), String> {
    let window = app.get_window("main").ok_or("Missing browser window")?;
    super::focus::suspend_for_profile_switch(app);
    super::runtime_profile::scope(app).time.flush();
    if let Some(id) = super::video::current(app) {
        super::video::restore(app, id)?;
    }
    super::media::retain_audio(app, from, target)?;
    let kept = super::media::playing(app).map(|p| super::layout::tab_label(p.id));
    let replace_shell = needs_shell_replacement(profiles, &shell)?;
    // Legacy storage needs one visit in its original shell to import its data.
    for (label, view) in app.webviews() {
        if label != "main" && kept.as_ref() != Some(&label) {
            view.close().map_err(|error| error.to_string())?;
        }
    }
    if replace_shell {
        app.get_webview("main")
            .ok_or("Missing browser shell")?
            .close()
            .map_err(|error| error.to_string())?;
    }
    // This dispatch runs after the close messages queued above.
    let (sender, receiver) = std::sync::mpsc::sync_channel(1);
    app.run_on_main_thread(move || {
        #[cfg(windows)]
        if replace_shell {
            release_environment();
        }
        let _ = sender.send(());
    })
    .map_err(|error| error.to_string())?;
    receiver
        .recv_timeout(std::time::Duration::from_secs(5))
        .map_err(|error| error.to_string())?;
    let first = super::runtime_profile::scope(app).browser.next_view_id()?;
    next.browser.reassign_view_ids(first)?;
    super::sleep::reset_for_profile_switch(app);
    super::layout::reset_for_profile_switch(app);
    super::webviews::reset_for_profile_switch(app);
    super::search::set_open(app, false)?;
    let web = next.web.clone().ok_or("Missing destination web storage")?;
    app.state::<super::runtime_profile::Runtime>()
        .swap(std::sync::Arc::new(next));
    if replace_shell {
        attach_shell(app, &window, web)?;
    }
    super::restore(app)?;
    // Keep the restart marker until the new profile has a working shell.
    let mut state = profiles.state.lock().map_err(|error| error.to_string())?;
    state.resume = false;
    save(&profiles.registry, &*state)?;
    profiles
        .resume
        .store(true, std::sync::atomic::Ordering::Release);
    drop(state);
    if !replace_shell {
        use tauri::Emitter;
        #[derive(Clone, Serialize)]
        struct Handoff {
            #[serde(flatten)]
            shell: ShellProfile,
            browser: super::state::BrowserState,
            icons: std::collections::BTreeMap<String, String>,
        }
        let browser = super::state::snapshot(app)?;
        let icons = super::media::sidebar_icons(app, &browser);
        app.emit_to(
            tauri::EventTarget::webview("main"),
            "profile-shell-changed",
            Handoff {
                shell,
                browser,
                icons,
            },
        )
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub fn attach_shell(
    app: &AppHandle,
    window: &tauri::Window,
    web: WebStorage,
) -> Result<(), String> {
    let profiles = app.state::<Profiles>();
    let roster = profiles.state.lock().map_err(|e| e.to_string())?;
    let profile = roster
        .profiles
        .iter()
        .find(|p| p.id == roster.active)
        .ok_or("Missing profile")?;
    let scope = super::runtime_profile::scope(app);
    // The original profile always hosts the shell in its own WebView2
    // directory. Only other profiles need the legacy storage check.
    let (owner, web) = if profile.id == ORIGINAL {
        (profile.id.clone(), web)
    } else if scope
        .data
        .join("shell-data.json")
        .try_exists()
        .map_err(|e| e.to_string())?
        || shell_profile(&scope.data, profile)?.data.is_some()
    {
        let local = profiles.root.parent().ok_or("Missing profile root")?;
        (ORIGINAL.to_string(), web_storage(local, ORIGINAL, false)?)
    } else {
        (profile.id.clone(), web)
    };
    drop(roster);
    let size = window.inner_size().map_err(|error| error.to_string())?;
    let builder = tauri::webview::WebviewBuilder::from_config(&app.config().app.windows[0])
        .data_directory(web.directory.clone());
    // Windows sizes the shell and page controllers in the same layout pass.
    #[cfg(not(windows))]
    let builder = builder.auto_resize();
    let builder = match web.identifier {
        Some(identifier) => builder.profile_identifier(identifier),
        None => builder,
    };
    let shell = window
        .add_child(builder, tauri::PhysicalPosition::new(0, 0), size)
        .map_err(|error| error.to_string())?;
    #[cfg(windows)]
    let _ = shell.with_webview(move |native| {
        SHELL_ENVIRONMENT.set(Some((web.directory, native.environment())));
    });
    #[cfg(not(windows))]
    let _ = shell;
    *profiles.shell_owner.lock().map_err(|e| e.to_string())? = owner;
    Ok(())
}

pub fn migration_script(app: &AppHandle) -> Result<Option<String>, String> {
    let Some(profiles) = app.try_state::<Profiles>() else {
        return Ok(None);
    };
    let roster = profiles.state.lock().map_err(|error| error.to_string())?;
    let Some(data) = roster
        .profiles
        .iter()
        .find(|p| p.id == roster.active)
        .and_then(|p| p.pending_shell_data.as_ref())
    else {
        return Ok(None);
    };
    let origin = if tauri::is_dev() {
        app.config()
            .build
            .dev_url
            .as_ref()
            .map(|url| url.origin().ascii_serialization())
    } else {
        Some("http://tauri.localhost".into())
    }
    .ok_or("Settings origin unavailable during migration")?;
    let encode = |value: &str| serde_json::to_string(value).map_err(|error| error.to_string());
    let expected_origin = encode(&origin)?;
    let id = encode(&roster.active)?;
    let settings = encode(&data.settings)?;
    let tasks = encode(&data.tasks)?;
    Ok(Some(format!(
        r#"(() => {{
            if (window !== top || location.origin !== {expected_origin}) return;
            const marker = "micro-profile-migrated";
            if (localStorage.getItem(marker) === {id}) return;
            localStorage.setItem("micro-settings", {settings});
            localStorage.setItem("micro-tasks-v1", {tasks});
            localStorage.setItem(marker, {id});
        }})();"#
    )))
}

pub fn manage(
    app: &AppHandle,
    action: Action,
    reply: impl FnOnce(Roster, bool) -> Result<(), String>,
) -> Result<(), String> {
    let profiles = app
        .try_state::<Profiles>()
        .ok_or("Profiles are unavailable in private windows.")?;
    let _operation = profiles
        .operation
        .lock()
        .map_err(|error| error.to_string())?;
    let live = cfg!(windows) && matches!(action, Action::Switch { .. });
    let switching = live || matches!(action, Action::Switch { .. } | Action::Migrate { .. });
    if switching && super::downloads::busy(app) {
        return Err("Wait for downloads to finish before switching.".into());
    }
    let from = profiles
        .state
        .lock()
        .map_err(|e| e.to_string())?
        .active
        .clone();
    if let Action::Delete { id } = &action {
        super::media::release_owner(app, id)?
    }
    let prepared = if let Action::Switch { id, .. } = &action {
        if live {
            let next = prepare_switch(&profiles, id)?;
            let roster = profiles.state.lock().map_err(|e| e.to_string())?;
            let target = roster
                .profiles
                .iter()
                .find(|p| &p.id == id)
                .ok_or("Unknown profile")?;
            let shell = shell_profile(&next.data, target)?;
            Some((next, shell))
        } else {
            None
        }
    } else {
        None
    };
    let keep_shell = match &prepared {
        Some((_, shell)) => !needs_shell_replacement(&profiles, shell)?,
        None => false,
    };
    let roster = profiles.apply(action, |id| {
        let removal = tauri::async_runtime::block_on(app.remove_profile(id));
        #[cfg(windows)]
        if removal.is_err() {
            return delete_native_profile(
                app,
                profiles.root.parent().ok_or("Missing profile root")?,
                id,
            );
        }
        removal.map_err(|error| error.to_string())
    })?;
    if switching {
        // When switching from Settings, save the
        // underlying page as active without waking it just before exit.
        if let Ok(state) = super::state::snapshot(app) {
            if state
                .tabs
                .iter()
                .any(|tab| tab.id == state.active_id && tab.url == "micro://settings")
            {
                let _ = super::state::close_tab(app, state.active_id);
            }
        }
        super::runtime_profile::scope(app).blocker.clone().flush();
        super::focus::checkpoint(app);
        super::runtime_profile::scope(app).time.clone().flush();
        let mut reply = Some(reply);
        if !keep_shell {
            if let Err(error) = reply.take().unwrap()(roster.clone(), true) {
                eprintln!("Recovering the selected profile after its switch reply failed: {error}");
                app.exit(73);
                return Ok(());
            }
        }
        if let Some((next, shell)) = prepared {
            if let Err(error) = switch_in_window(app, &profiles, next, shell, from, &roster.active)
            {
                eprintln!("Recovering the selected profile after a webview switch failed: {error}");
                if let Some(reply) = reply {
                    let _ = reply(roster, true);
                }
                app.exit(73);
            } else if let Some(reply) = reply {
                reply(roster, false)?;
            }
        } else {
            app.exit(73);
        }
        Ok(())
    } else {
        reply(roster, false)
    }
}

#[cfg(windows)]
pub fn external_web(app: &AppHandle) -> Result<WebStorage, String> {
    let roster = read(&super::launch::directory(app)?.join("profiles.json"))?;
    let local = app
        .path()
        .app_local_data_dir()
        .map_err(|error| error.to_string())?;
    let storage = roster.storage(&local, &roster.active)?;
    storage.verify_runtime()?;
    Ok(storage)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn setup_is_offered_once_across_restarts() {
        let tmp = tempfile::tempdir().unwrap();
        let registry = tmp.path().join("profiles.json");
        let mut roster = read(&registry).unwrap();
        assert!(claim_setup(&registry, &mut roster).unwrap());
        assert!(!claim_setup(&registry, &mut roster).unwrap());
        assert!(!claim_setup(&registry, &mut read(&registry).unwrap()).unwrap());
    }

    #[test]
    fn lazy_and_protected() {
        let tmp = tempfile::tempdir().unwrap();
        let p = Profiles::open(tmp.path().join("data"), tmp.path().join("local")).unwrap();
        let apply = |action| p.apply(action, |_| Ok(()));
        let create = |name: &str| Action::Create {
            name: name.into(),
            color: 2,
            avatar: None,
        };
        let id = apply(create("Work")).unwrap().profiles[1].id.clone();
        assert!(!p.root.exists());
        let storage = web_storage(p.root.parent().unwrap(), &id, false).unwrap();
        assert_eq!(storage.identifier.is_some(), cfg!(windows));
        let legacy = p.root.join(&id).join("webview");
        fs::create_dir_all(&legacy).unwrap();
        let preserved = web_storage(p.root.parent().unwrap(), &id, false).unwrap();
        assert_eq!(preserved.directory, legacy);
        assert!(preserved.identifier.is_none());
        assert!(apply(create(" work ")).is_err());
        for key in ["personal", "../data", "unknown"] {
            assert!(apply(Action::Delete { id: key.into() }).is_err());
        }
        apply(Action::Edit {
            id: id.clone(),
            name: "Office".into(),
            color: 3,
            avatar: Some(Avatar::Icon {
                name: "briefcase".into(),
            }),
        })
        .unwrap();
        apply(Action::SetStartup {
            id: Some(id.clone()),
        })
        .unwrap();
        let opened = Profiles::open(tmp.path().join("data"), tmp.path().join("local")).unwrap();
        let roster = opened.apply(Action::List, |_| Ok(())).unwrap();
        assert_eq!(roster.active, id);
        assert!(matches!(
            roster.profiles[1].avatar,
            Some(Avatar::Icon { .. })
        ));
        fs::create_dir_all(p.root.join(&id)).unwrap();
        apply(Action::Delete { id: id.clone() }).unwrap();
        assert!(!p.root.join(id).exists());
        assert!(apply(Action::List).unwrap().startup.is_none());
        assert!(p.data.exists());
    }
}
