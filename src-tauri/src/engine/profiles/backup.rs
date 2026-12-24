//! Portable profile data. No filesystem paths or WebView storage from the archive.
use super::*;
use crate::engine::{
    hidden::{MAX_RULES, Rule},
    site_styles,
};
use crate::engine::{notes, recent::Recent, state};
use serde_json::Value;
use std::collections::BTreeMap;

#[derive(Default, Serialize, Deserialize)]
struct Edits {
    pages: BTreeMap<String, Vec<Rule>>,
    css: Option<String>,
}
type Sites = BTreeMap<String, Edits>;

fn origin(path: &str) -> Result<String, String> {
    let url = tauri::Url::parse(path).map_err(|_| "Invalid site address")?;
    let site = url.origin().ascii_serialization();
    if !matches!(url.scheme(), "http" | "https") || format!("{}{}", site, url.path()) != path {
        return Err("Invalid site path".into());
    }
    Ok(site)
}
fn export_sites(dir: &Path) -> Result<Sites, String> {
    let mut sites = Sites::new();
    let pages: BTreeMap<String, Vec<Rule>> = serde_json::from_value(read_json(
        dir,
        "hidden-elements.json",
        serde_json::json!({}),
    )?)
    .map_err(|e| e.to_string())?;
    let styles: BTreeMap<String, String> =
        serde_json::from_value(read_json(dir, "site-styles.json", serde_json::json!({}))?)
            .map_err(|e| e.to_string())?;
    for (path, rules) in pages {
        sites
            .entry(origin(&path)?)
            .or_default()
            .pages
            .insert(path, rules);
    }
    for (site, css) in styles {
        sites.entry(site).or_default().css = Some(css);
    }
    Ok(sites)
}
fn restore_sites(dir: &Path, sites: Sites) -> Result<(), String> {
    let mut pages = BTreeMap::new();
    let mut styles = BTreeMap::new();
    for (site, edits) in sites {
        if origin(&format!("{site}/"))? != site {
            return Err("Invalid website".into());
        }
        for (path, rules) in edits.pages {
            if origin(&path)? != site || rules.len() > MAX_RULES || !rules.iter().all(Rule::valid) {
                return Err("Invalid element changes".into());
            }
            pages.insert(path, rules);
        }
        if let Some(css) = edits.css {
            if css.len() > site_styles::MAX_BYTES {
                return Err("Site stylesheet too large".into());
            }
            styles.insert(site, css);
        }
    }
    if !pages.is_empty() {
        save(&dir.join("hidden-elements.json"), &pages)?;
    }
    if !styles.is_empty() {
        save(&dir.join("site-styles.json"), &styles)?;
    }
    Ok(())
}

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
    #[serde(default, skip_serializing_if = "Option::is_none")]
    organization: Option<notes::Catalog>,
    #[serde(default, skip_serializing_if = "Sites::is_empty")]
    sites: Sites,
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

#[derive(Clone, Copy, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum Section {
    Tabs,
    Bookmarks,
    History,
    Tasks,
    Notes,
    Settings,
    Wallpaper,
    Customizations,
}

fn export(
    store: &Profiles,
    roster: &Roster,
    selected: Option<String>,
    sections: &[Section],
) -> Result<String, String> {
    use Section::*;
    if sections.is_empty() {
        return Err("Choose at least one category.".into());
    }
    let include = |item| sections.contains(&item);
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
        let mut shell = ShellData {
            settings: "{}".into(),
            tasks: r#"{"tasks":[],"lists":[]}"#.into(),
        };
        if include(Settings) || include(Tasks) || include(Bookmarks) || include(Wallpaper) {
            let source = shell_profile(&dir, p)?
                .data
                .ok_or_else(|| format!("Open {} once before exporting.", p.name))?;
            if include(Tasks) {
                shell.tasks = source.tasks;
            }
            if include(Settings) || include(Bookmarks) || include(Wallpaper) {
                let mut values: serde_json::Map<String, Value> =
                    serde_json::from_str(&source.settings).map_err(|e| e.to_string())?;
                values.retain(|key, _| match key.as_str() {
                    "bookmarks" => include(Bookmarks),
                    "wallpaperMode" | "wallpaperPreset" | "wallpaperImage" | "wallpaperColor" => {
                        include(Wallpaper)
                    }
                    _ => include(Settings),
                });
                shell.settings = Value::Object(values).to_string();
            }
        }
        check_shell(&shell)?;
        let mut raw = if include(Tabs) {
            read_json(&dir, "browser-session.json", Value::Null)?
        } else {
            Value::Null
        };
        if !include(History) {
            if let Some(obj) = raw.as_object_mut() {
                obj.remove("journeys");
            }
        }
        let session = state::portable_session(raw)?;
        let history = if include(History) {
            serde_json::from_value(read_json(&dir, "recent.json", serde_json::json!([]))?)
                .map_err(|e| e.to_string())?
        } else {
            vec![]
        };
        profiles.push(Portable {
            name: p.name.clone(),
            color: if include(Settings) { p.color } else { 0 },
            avatar: if include(Settings) {
                p.avatar.clone()
            } else {
                None
            },
            sites: if include(Customizations) {
                export_sites(&dir)?
            } else {
                Sites::new()
            },
            shell,
            session,
            history,
            organization: if include(Notes) {
                notes::snapshot_catalog(&dir.join("Notes"), &mut budget)
                    .map_err(|e| e.to_string())?
            } else {
                None
            },
            notes: if include(Notes) {
                notes::snapshot(&dir.join("Notes"), &mut budget)
                    .map_err(|e| format!("Cannot back up notes for {}: {e}", p.name))?
            } else {
                vec![]
            },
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
        restore_sites(&data, p.sites)?;
        if let Some(catalog) = p.organization {
            notes::restore_catalog(&data.join("Notes"), catalog, &p.notes)
                .map_err(|e| e.to_string())?;
        }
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
        sections: Vec<Section>,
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
        Transfer::Export { id, sections } => {
            Ok(Value::String(export(&store, &roster, id, &sections)?))
        }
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
    fn site_backup_preserves_rules_and_rejects_cross_origin_paths() {
        let dir = tempfile::tempdir().unwrap();
        let sample = serde_json::json!({"https://example.org":{"css":"body{color:red}","pages":{"https://example.org/a":["header",{"selector":"nav","x":3,"y":4,"inline":false}]}}});
        restore_sites(dir.path(), serde_json::from_value(sample.clone()).unwrap()).unwrap();
        assert_eq!(
            serde_json::to_value(export_sites(dir.path()).unwrap()).unwrap(),
            sample
        );
        let invalid =
            serde_json::json!({"https://example.org":{"pages":{"https://other.org/a":["header"]}}});
        assert!(restore_sites(dir.path(), serde_json::from_value(invalid).unwrap()).is_err());
    }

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
        let shell=ShellData{settings:json!({"askLast":false,"askMany":false,"askQuit":true,"askGroup":false,"wallpaperPreset":"fjord","bookmarks":[{"url":"https://one.test/","title":"One"}]}).to_string(),tasks:json!({"tasks":[{"id":"a","title":"Plan"}],"lists":[]}).to_string()};
        save(&from.data.join("shell-data.json"), &shell).unwrap();
        save(&dir.join("shell-data.json"), &shell).unwrap();
        save(
            &dir.join("recent.json"),
            &json!([{"title":"Work","url":"https://work.test/","time":100,"visits":4}]),
        )
        .unwrap();
        save(&dir.join("browser-session.json"),&json!({"active_id":2,"next_id":3,"journeys":{"2":{"urls":["https://previous.test/","https://work.test/","https://next.test/"],"at":1}},"tabs":[{"id":1,"url":"https://secret.test/?token=secret","title":"Secret"},{"id":2,"url":"https://work.test/","title":"Work","pinned":true}]})).unwrap();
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
        use Section::*;
        let full = &[Tabs, Bookmarks, History, Tasks, Notes, Settings, Wallpaper];
        let single = export(&from, &roster, Some(work.clone()), full).unwrap();
        assert!(single.contains("previous.test") && single.contains("next.test"));
        assert!(export(&from, &roster, None, &[]).is_err());
        for kind in full {
            let partial = export(&from, &roster, Some(work.clone()), &[*kind]).unwrap();
            assert!(!partial.contains("previous.test") && !partial.contains("next.test"));
            let profile = serde_json::from_str::<Archive>(&partial)
                .unwrap()
                .profiles
                .remove(0);
            assert_eq!(
                profile.shell.settings.contains("one.test"),
                *kind == Bookmarks
            );
            assert_eq!(profile.shell.settings.contains("fjord"), *kind == Wallpaper);
            assert_eq!(profile.shell.tasks.contains("Plan"), *kind == Tasks);
            let settings: Value = serde_json::from_str(&profile.shell.settings).unwrap();
            for key in ["askLast", "askMany", "askQuit", "askGroup"] {
                assert_eq!(settings.get(key).is_some(), *kind == Settings);
            }
            assert_eq!(profile.color == 4, *kind == Settings);
            assert_eq!(!profile.notes.is_empty(), *kind == Notes);
            assert_eq!(!profile.history.is_empty(), *kind == History);
            assert_eq!(
                profile.session.to_string().contains("work.test"),
                *kind == Tabs
            );
            let temp = tempfile::tempdir().unwrap();
            restore(&open(temp.path()), &mut Roster::default(), partial, None).unwrap();
        }
        assert!(!single.contains("Personal") && !single.contains("secret"));
        assert!(single.contains("ሰላም") && single.contains("\"pinned\":true"));
        let all = export(&from, &roster, None, full).unwrap();
        assert!(!all.contains("secret"));
        let mut target = Roster::default();
        assert_eq!(
            restore(&to, &mut target, all.clone(), Some(1)).unwrap(),
            vec!["Work"]
        );
        let restored = &target.profiles[1];
        assert_ne!(restored.id, *work);
        let result = export(&to, &target, Some(restored.id.clone()), full).unwrap();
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
