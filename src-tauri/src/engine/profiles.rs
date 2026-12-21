//! One running browser owns one profile. Inactive profiles are metadata only.
use serde::{Deserialize, Serialize};
use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::{AppHandle, Manager};
use uuid::Uuid;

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
pub struct Profile {
    id: String,
    name: String,
    color: u8,
    #[serde(default)]
    avatar: Option<Avatar>,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Roster {
    pub active: String,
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
            active: ORIGINAL.into(),
            startup: None,
            profiles: vec![Profile {
                id: ORIGINAL.into(),
                name: "Personal".into(),
                color: 0,
                avatar: None,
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
    pub web: PathBuf,
    pub resume: bool,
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

fn save(path: &Path, roster: &Roster) -> Result<(), String> {
    let mut file =
        tempfile::NamedTempFile::new_in(path.parent().unwrap()).map_err(|e| e.to_string())?;
    file.write_all(&serde_json::to_vec(roster).map_err(|e| e.to_string())?)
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
        let (data, web) = if roster.active == ORIGINAL {
            (original, local)
        } else {
            let dir = root.join(&roster.active);
            (dir.join("data"), dir.join("webview"))
        };
        if std::env::var_os("WEBVIEW2_USER_DATA_FOLDER").is_some() && roster.active != ORIGINAL {
            return Err("A WebView2 directory override prevents profile isolation.".into());
        }
        if persist {
            save(&registry, &roster)?;
        }
        Ok(Self {
            registry,
            root,
            state: Mutex::new(roster),
            data,
            web,
            resume,
        })
    }

    fn apply(&self, action: Action) -> Result<Roster, String> {
        let mut current = self.state.lock().map_err(|e| e.to_string())?;
        if current.resume {
            return Err("Profile switch in progress".into());
        }
        let mut next = current.clone();
        match action {
            Action::List => {
                next.resume = self.resume;
                return Ok(next);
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
                next.startup = id;
            }
            Action::Switch { id, preferences } => {
                if id == current.active || !next.profiles.iter().any(|p| p.id == id) {
                    return Err("Choose a different profile.".into());
                }
                if std::env::var_os("WEBVIEW2_USER_DATA_FOLDER").is_some() {
                    return Err("A WebView2 directory override prevents profile switching.".into());
                }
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
        Ok(next)
    }
}

impl Roster {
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
            });
        }
        Ok(())
    }
}

pub fn web_directory(app: &AppHandle) -> Result<PathBuf, String> {
    if let Some(profiles) = app.try_state::<Profiles>() {
        return Ok(profiles.web.clone());
    }
    if let Some(private) = app.try_state::<super::launch::PrivateDirectory>() {
        return Ok(private.0.join("webview"));
    }
    app.path().app_local_data_dir().map_err(|e| e.to_string())
}

pub fn manage(app: &AppHandle, action: Action) -> Result<Roster, String> {
    let profiles = app
        .try_state::<Profiles>()
        .ok_or("Profiles are unavailable in private windows.")?;
    let switching = matches!(action, Action::Switch { .. });
    if switching && super::downloads::busy(app) {
        return Err("Wait for downloads to finish before switching.".into());
    }
    let roster = profiles.apply(action)?;
    if switching {
        // The switch dialog lives in a temporary Settings tab. Save the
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
        app.state::<super::blocker::Blocker>().flush();
        super::focus::checkpoint(app);
        app.state::<super::browsing_time::BrowsingTime>().flush();
        app.exit(73);
    }
    Ok(roster)
}

#[cfg(windows)]
pub fn external_web(app: &AppHandle) -> Result<PathBuf, String> {
    let active = read(&super::launch::directory(app)?.join("profiles.json"))?.active;
    let local = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    if active == ORIGINAL {
        Ok(local)
    } else if std::env::var_os("WEBVIEW2_USER_DATA_FOLDER").is_some() {
        Err("WebView2 directory override".into())
    } else {
        Ok(local.join("MicroProfiles").join(active).join("webview"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn lazy_and_protected() {
        let tmp = tempfile::tempdir().unwrap();
        let p = Profiles::open(tmp.path().join("data"), tmp.path().join("local")).unwrap();
        let create = |name: &str| Action::Create {
            name: name.into(),
            color: 2,
            avatar: None,
        };
        let id = p.apply(create("Work")).unwrap().profiles[1].id.clone();
        assert!(!p.root.exists());
        assert!(p.apply(create(" work ")).is_err());
        for key in ["personal", "../data", "unknown"] {
            assert!(p.apply(Action::Delete { id: key.into() }).is_err());
        }
        p.apply(Action::Edit {
            id: id.clone(),
            name: "Office".into(),
            color: 3,
            avatar: Some(Avatar::Icon {
                name: "briefcase".into(),
            }),
        })
        .unwrap();
        p.apply(Action::SetStartup {
            id: Some(id.clone()),
        })
        .unwrap();
        let opened = Profiles::open(tmp.path().join("data"), tmp.path().join("local")).unwrap();
        let roster = opened.apply(Action::List).unwrap();
        assert_eq!(roster.active, id);
        assert!(matches!(
            roster.profiles[1].avatar,
            Some(Avatar::Icon { .. })
        ));
        fs::create_dir_all(p.root.join(&id)).unwrap();
        p.apply(Action::Delete { id: id.clone() }).unwrap();
        assert!(!p.root.join(id).exists());
        assert!(p.apply(Action::List).unwrap().startup.is_none());
        assert!(p.data.exists());
    }
}
