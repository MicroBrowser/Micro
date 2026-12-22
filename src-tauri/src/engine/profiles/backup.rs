//! Portable profile data. No filesystem paths or WebView storage from the archive.
use super::*;
use crate::engine::{notes, recent::Recent, state};
use serde_json::Value;

const LIMIT: usize = 64 * 1024 * 1024;
#[derive(Deserialize, Serialize)]
struct Archive {
    version: u8,
    profiles: Vec<Portable>,
}
#[derive(Deserialize, Serialize)]
struct Portable {
    name: String,
    color: u8,
    avatar: Option<Avatar>,
    shell: ShellData,
    session: Value,
    history: Vec<HistoryRow>,
    notes: Vec<notes::SavedNote>,
}
#[derive(Deserialize, Serialize)]
struct HistoryRow {
    url: String,
    title: String,
    time: i64,
    visits: u32,
}

fn check_shell(shell: &ShellData) -> Result<(), String> {
    if !shell.valid() {
        return Err("Invalid settings or tasks.".into());
    }
    let data: Value = serde_json::from_str(&shell.tasks).map_err(|e| e.to_string())?;
    for key in ["tasks", "lists"] {
        for item in data[key].as_array().ok_or("Invalid task list")? {
            if !item["id"].is_string() || !item["title"].is_string() {
                return Err("Invalid task or list.".into());
            }
            if let Some(link) = item.get("link") {
                let url = link.as_str().ok_or("Invalid task link")?;
                if !url.is_empty()
                    && !tauri::Url::parse(url).is_ok_and(|u| {
                        matches!(u.scheme(), "https" | "http")
                            && u.username().is_empty()
                            && u.password().is_none()
                    })
                {
                    return Err("Invalid task link.".into());
                }
            }
        }
    }
    Ok(())
}

fn read_json(dir: &Path, file: &str, default: Value) -> Result<Value, String> {
    match fs::read(dir.join(file)) {
        Ok(data) => serde_json::from_slice(&data).map_err(|e| e.to_string()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(default),
        Err(e) => Err(e.to_string()),
    }
}

fn export(store: &Profiles, roster: &Roster, selected: Option<String>) -> Result<String, String> {
    let mut profiles = vec![];
    let mut budget = LIMIT;
    for p in roster
        .profiles
        .iter()
        .filter(|p| selected.as_ref().is_none_or(|id| &p.id == id))
    {
        let dir = if p.id == ORIGINAL {
            store.registry.parent().ok_or("Missing root")?.to_owned()
        } else {
            store.root.join(&p.id).join("data")
        };
        let shell = shell_profile(&dir, p)?
            .data
            .ok_or_else(|| format!("Open {} once before exporting.", p.name))?;
        check_shell(&shell)?;
        let session =
            state::portable_session(read_json(&dir, "browser-session.json", Value::Null)?)?;
        let history =
            serde_json::from_value(read_json(&dir, "recent.json", serde_json::json!([]))?)
                .map_err(|e| e.to_string())?;
        profiles.push(Portable {
            name: p.name.clone(),
            color: p.color,
            avatar: p.avatar.clone(),
            shell,
            session,
            history,
            notes: notes::snapshot(&dir.join("Notes"), &mut budget)
                .map_err(|e| format!("Cannot back up notes for {}: {e}", p.name))?,
        });
    }
    if profiles.is_empty() {
        return Err("Profile unavailable.".into());
    }
    let text = serde_json::to_string(&Archive {
        version: 1,
        profiles,
    })
    .map_err(|e| e.to_string())?;
    if text.len() > LIMIT {
        return Err("Backup exceeds 64 MB. Export individual profiles.".into());
    }
    Ok(text)
}

fn restore(
    store: &Profiles,
    roster: &mut Roster,
    text: String,
    selection: Option<usize>,
) -> Result<Vec<String>, String> {
    if text.len() > LIMIT {
        return Err("Backup exceeds 64 MB.".into());
    }
    let archive: Archive = serde_json::from_str(&text).map_err(|_| "Invalid Micro backup.")?;
    if archive.version != 1
        || archive.profiles.is_empty()
        || selection.is_some_and(|i| i >= archive.profiles.len())
    {
        return Err("Unsupported backup or missing profile.".into());
    }
    let mut next = roster.clone();
    let mut names = vec![];
    let mut staged = vec![];
    fs::create_dir_all(&store.root).map_err(|e| e.to_string())?;
    for (index, p) in archive.profiles.into_iter().enumerate() {
        if selection.is_some_and(|i| index != i) {
            continue;
        }
        check_shell(&p.shell)?;
        if p.history.len() > 250 || p.session.is_null() {
            return Err("Invalid profile contents.".into());
        }
        let session = state::portable_session(p.session)?;
        let mut name = p.name.trim().to_owned();
        let mut suffix = 1;
        while next
            .profiles
            .iter()
            .any(|existing| existing.name.to_lowercase() == name.to_lowercase())
        {
            suffix += 1;
            name = format!(
                "{} ({suffix})",
                p.name.chars().take(30).collect::<String>().trim()
            );
        }
        next.upsert(None, name.clone(), p.color, p.avatar)?;
        let id = &next.profiles.last().ok_or("Missing profile")?.id;
        let temp = tempfile::tempdir_in(&store.root).map_err(|e| e.to_string())?;
        let data = temp.path().join("data");
        fs::create_dir(&data).map_err(|e| e.to_string())?;
        notes::restore_saved(&data.join("Notes"), p.notes).map_err(|e| e.to_string())?;
        save(&data.join("shell-data.json"), &p.shell)?;
        save(&data.join("browser-session.json"), &session)?;
        Recent::open(data.join("recent.json")).import(
            p.history
                .into_iter()
                .map(|h| (h.url, h.title, h.time, h.visits))
                .collect(),
        )?;
        staged.push((temp, store.root.join(id)));
        names.push(name);
    }
    // Publish the roster only after every separate profile directory is ready.
    let mut created = vec![];
    let commit = (|| {
        for (temp, dest) in staged {
            fs::rename(temp.path(), &dest).map_err(|e| e.to_string())?;
            created.push(dest);
        }
        save(&store.registry, &next)
    })();
    if let Err(error) = commit {
        for dir in created {
            let _ = fs::remove_dir_all(dir);
        }
        return Err(error);
    }
    *roster = next;
    Ok(names)
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Transfer {
    Export {
        id: Option<String>,
    },
    Restore {
        text: String,
        selection: Option<usize>,
    },
    History {
        rows: Vec<(String, String, i64, u32)>,
    },
}

pub fn transfer(app: &AppHandle, owner: String, action: Transfer) -> Result<Value, String> {
    let store = app.state::<Profiles>();
    let _op = store.operation.lock().map_err(|e| e.to_string())?;
    let mut roster = store.state.lock().map_err(|e| e.to_string())?;
    if roster.resume
        || roster.active != owner
        || state::active_id(app).is_none_or(|id| state::private(app, id))
    {
        return Err("Return to the original regular profile first.".into());
    }
    match action {
        Transfer::Export { id } => Ok(Value::String(export(&store, &roster, id)?)),
        Transfer::Restore { text, selection } => {
            restore(&store, &mut roster, text, selection).map(Value::from)
        }
        Transfer::History { rows } => super::super::runtime_profile::scope(app)
            .recent
            .import(rows)
            .map(Value::from),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    #[test]
    fn portable_profile_roundtrip() {
        let source = tempfile::tempdir().unwrap();
        let other = tempfile::tempdir().unwrap();
        let open = |root: &Path| Profiles::open(root.join("data"), root.join("local")).unwrap();
        let from = open(source.path());
        let to = open(other.path());
        let mut roster = Roster::default();
        roster.upsert(None, "Work".into(), 4, None).unwrap();
        let work = &roster.profiles[1].id;
        let dir = from.root.join(work).join("data");
        fs::create_dir_all(&dir).unwrap();
        let shell=ShellData{settings:json!({"wallpaperPreset":"fjord","bookmarks":[{"url":"https://one.test/","title":"One"}]}).to_string(),tasks:json!({"tasks":[{"id":"a","title":"Plan"}],"lists":[]}).to_string()};
        save(&from.data.join("shell-data.json"), &shell).unwrap();
        save(&dir.join("shell-data.json"), &shell).unwrap();
        save(
            &dir.join("recent.json"),
            &json!([{"title":"Work","url":"https://work.test/","time":100,"visits":4}]),
        )
        .unwrap();
        save(&dir.join("browser-session.json"),&json!({"active_id":2,"next_id":3,"tabs":[{"id":1,"url":"https://secret.test/?token=secret","title":"Secret"},{"id":2,"url":"https://work.test/","title":"Work","pinned":true}]})).unwrap();
        fs::write(dir.join("Cookies"), "cookie_secret").unwrap();
        fs::write(dir.join("Login Data"), "login_secret").unwrap();
        fs::create_dir_all(dir.join("Notes")).unwrap();
        fs::write(dir.join("Notes/plan.md"), "note_secret").unwrap();
        let id = "cb7b280b-bba5-43e7-af5d-072c2c1ccf82";
        fs::write(dir.join(format!("Notes/{id}.md")), "# Plan\n\nሰላም").unwrap();
        fs::write(dir.join(format!("Notes/{id}.pin")), "").unwrap();
        fs::write(
            dir.join(format!("Notes/{id}.deleted-12.md")),
            "deleted_secret",
        )
        .unwrap();
        let single = export(&from, &roster, Some(work.clone())).unwrap();
        assert!(!single.contains("Personal") && !single.contains("secret"));
        assert!(single.contains("ሰላም") && single.contains("\"pinned\":true"));
        let all = export(&from, &roster, None).unwrap();
        assert!(!all.contains("secret"));
        let mut target = Roster::default();
        assert_eq!(
            restore(&to, &mut target, all.clone(), Some(1)).unwrap(),
            vec!["Work"]
        );
        let restored = &target.profiles[1];
        assert_ne!(restored.id, *work);
        let result = export(&to, &target, Some(restored.id.clone())).unwrap();
        assert_eq!(single, result);
        assert_eq!(
            restore(&to, &mut target, all.clone(), None).unwrap(),
            vec!["Personal (2)", "Work (2)"]
        );
        assert_eq!(open(other.path()).state.lock().unwrap().profiles.len(), 4);
        let mut bad: Value = serde_json::from_str(&all).unwrap();
        let mut unsafe_note = bad.clone();
        unsafe_note["profiles"][1]["notes"][0]["id"] = json!("../outside");
        assert!(restore(&to, &mut target, unsafe_note.to_string(), None).is_err());
        bad["profiles"][1]["session"]["tabs"][0]["private"] = json!(true);
        assert!(restore(&to, &mut target, bad.to_string(), None).is_err());
        assert_eq!(target.profiles.len(), 4);
        assert_eq!(fs::read_dir(&to.root).unwrap().count(), 3);
        assert_eq!(target.active, ORIGINAL);
    }
}
