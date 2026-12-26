//! Read only the selected local profile's bookmark and history stores.
use super::recent::Recent;
use rusqlite::{Connection, OpenFlags};
use serde::Serialize;
use std::{
    env, fs,
    path::{Path, PathBuf},
};
use tauri::Url;

#[derive(Serialize)]
pub struct Profile {
    id: String,
    browser: String,
    name: String,
    bookmarks: bool,
    history: bool,
    #[serde(skip)]
    path: PathBuf,
    #[serde(skip)]
    gecko: bool,
}

fn discover(local: &Path, roaming: &Path) -> Vec<Profile> {
    let mut profiles = Vec::new();
    for (browser, root, gecko) in [
        (
            "Brave",
            local.join("BraveSoftware/Brave-Browser/User Data"),
            false,
        ),
        ("Edge", local.join("Microsoft/Edge/User Data"), false),
        ("Chrome", local.join("Google/Chrome/User Data"), false),
        ("Chromium", local.join("Chromium/User Data"), false),
        ("Vivaldi", local.join("Vivaldi/User Data"), false),
        ("Opera", roaming.join("Opera Software/Opera Stable"), false),
        (
            "Opera GX",
            roaming.join("Opera Software/Opera GX Stable"),
            false,
        ),
        ("Firefox", roaming.join("Mozilla/Firefox/Profiles"), true),
        ("Zen", roaming.join("zen/Profiles"), true),
        ("LibreWolf", roaming.join("LibreWolf/Profiles"), true),
    ] {
        let Ok(dirs) = fs::read_dir(&root) else {
            continue;
        };
        let legacy = browser.starts_with("Opera") && !root.join("Default").exists();
        let paths = dirs
            .flatten()
            .map(|dir| (dir.path(), dir.file_name().to_string_lossy().into_owned()));
        for (path, name) in paths.chain(legacy.then(|| (root, "Default".to_owned()))) {
            if !gecko && name != "Default" && !name.starts_with("Profile ") {
                continue;
            }
            let places = path.join("places.sqlite").is_file();
            let bookmarks = if gecko {
                places
            } else {
                path.join("Bookmarks").is_file()
            };
            let history = if gecko {
                places
            } else {
                path.join("History").is_file()
            };
            if bookmarks || history {
                profiles.push(Profile {
                    id: format!("{browser}/{name}"),
                    browser: browser.into(),
                    name,
                    path,
                    gecko,
                    bookmarks,
                    history,
                });
            }
        }
    }
    profiles.sort_by(|a, b| a.id.cmp(&b.id));
    profiles
}

pub fn profiles() -> Vec<Profile> {
    let (Some(local), Some(roaming)) = (env::var_os("LOCALAPPDATA"), env::var_os("APPDATA")) else {
        return vec![];
    };
    discover(Path::new(&local), Path::new(&roaming))
}

#[derive(Serialize)]
pub struct Bookmark {
    url: String,
    title: String,
}

#[derive(Default, Serialize)]
pub struct Imported {
    bookmarks: Vec<Bookmark>,
    history: usize,
    skipped: usize,
}

fn add(out: &mut Imported, raw: &str, title: &str) {
    if let Ok(url) = Url::parse(raw)
        && matches!(url.scheme(), "http" | "https")
        && url.username().is_empty()
        && url.password().is_none()
        && url.host_str() != Some(super::constants::INTERNAL_HOST)
        && url.as_str().len() <= 2048
        && out.bookmarks.len() < 10000
    {
        out.bookmarks.push(Bookmark {
            url: url.into(),
            title: title.chars().take(256).collect(),
        });
    } else {
        out.skipped += 1;
    }
}

fn descendants(node: &serde_json::Value, out: &mut Imported) {
    if let Some(raw) = node["url"].as_str() {
        add(out, raw, node["name"].as_str().unwrap_or(""));
    }
    if let Some(children) = node["children"].as_array() {
        for child in children {
            descendants(child, out);
        }
    }
}

fn read(
    profile: Profile,
    bookmarks: bool,
    history: bool,
    recent: &Recent,
) -> Result<Imported, String> {
    let deadline = std::time::Instant::now() + std::time::Duration::from_secs(15);
    let mut out = Imported::default();
    let retry = format!(
        "Close {} and try again. The selected profile could not be read.",
        profile.browser
    );
    if bookmarks && !profile.gecko {
        let file = profile.path.join("Bookmarks");
        if file.metadata().map_err(|_| &retry)?.len() > 32 * 1024 * 1024 {
            return Err("Bookmarks file exceeds 32 MB.".into());
        }
        let data: serde_json::Value =
            serde_json::from_slice(&fs::read(file).map_err(|_| &retry)?).map_err(|_| &retry)?;
        for root in data["roots"].as_object().ok_or(&retry)?.values() {
            descendants(root, &mut out);
        }
    }
    if history || (bookmarks && profile.gecko) {
        let file = profile.path.join(if profile.gecko {
            "places.sqlite"
        } else {
            "History"
        });
        let db = Connection::open_with_flags(
            file,
            OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX,
        )
        .map_err(|_| &retry)?;
        db.busy_timeout(std::time::Duration::from_secs(2))
            .map_err(|_| &retry)?;
        db.progress_handler(10000, Some(move || std::time::Instant::now() >= deadline));
        db.execute_batch("PRAGMA trusted_schema=OFF; PRAGMA query_only=ON;")
            .map_err(|_| &retry)?;
        if bookmarks && profile.gecko {
            let mut stmt=db.prepare("SELECT p.url,coalesce(b.title,p.title,'') FROM moz_bookmarks b JOIN moz_places p ON b.fk=p.id WHERE b.type=1 ORDER BY b.dateAdded").map_err(|_|&retry)?;
            let mut rows = stmt.query([]).map_err(|_| &retry)?;
            while let Some(row) = rows.next().map_err(|_| &retry)? {
                add(
                    &mut out,
                    &row.get::<_, String>(0).map_err(|_| &retry)?,
                    &row.get::<_, String>(1).map_err(|_| &retry)?,
                );
            }
        }
        if history {
            let query = if profile.gecko {
                "SELECT url,coalesce(title,''),last_visit_date/1000,visit_count FROM moz_places WHERE last_visit_date>0 AND hidden=0 ORDER BY last_visit_date DESC LIMIT 250"
            } else {
                "SELECT url,coalesce(title,''),last_visit_time/1000-11644473600000,visit_count FROM urls WHERE last_visit_time>0 AND hidden=0 ORDER BY last_visit_time DESC LIMIT 250"
            };
            let mut stmt = db.prepare(query).map_err(|_| &retry)?;
            let rows = stmt
                .query_map([], |row| {
                    Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?))
                })
                .map_err(|_| &retry)?
                .collect::<Result<Vec<_>, _>>()
                .map_err(|_| &retry)?;
            let count = rows.len();
            if std::time::Instant::now() >= deadline {
                return Err(retry);
            }
            out.history = recent.import(rows)?;
            out.skipped += count - out.history;
        }
    }
    Ok(out)
}

pub fn import(
    recent: &Recent,
    id: String,
    bookmarks: bool,
    history: bool,
) -> Result<Imported, String> {
    let profile = profiles()
        .into_iter()
        .find(|p| p.id == id)
        .ok_or("Profile unavailable. Refresh the list.")?;
    read(profile, bookmarks, history, recent)
}

#[cfg(windows)]
pub fn export(kind: String, content: String) -> Result<bool, String> {
    use std::io::Write;
    let (name, ext) = match kind.as_str() {
        "backup" if content.starts_with("MICRO-2:") => ("Micro profiles", "micro"),
        "backup" => return Err("Only encrypted Micro backups can be saved.".into()),
        "bookmarks" => ("Micro bookmarks", "html"),
        "history" => ("Micro history", "csv"),
        _ => return Err("Unsupported file format.".into()),
    };
    let Some(path) = rfd::FileDialog::new()
        .set_file_name(format!("{name}.{ext}"))
        .add_filter(name, &[ext])
        .save_file()
    else {
        return Ok(false);
    };
    if !path
        .extension()
        .is_some_and(|s| s.eq_ignore_ascii_case(ext))
    {
        return Err(format!("Choose a .{ext} file."));
    }
    let mut tmp = tempfile::NamedTempFile::new_in(path.parent().ok_or("Invalid destination")?)
        .map_err(|e| e.to_string())?;
    tmp.write_all(content.as_bytes())
        .map_err(|e| e.to_string())?;
    tmp.persist(path).map_err(|e| e.to_string())?;
    Ok(true)
}
#[cfg(not(windows))]
pub fn export(_: String, _: String) -> Result<bool, String> {
    Err("File export requires Windows.".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn opera_uses_legacy_or_default_profile_without_duplicates() {
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path().join("Opera Software/Opera GX Stable");
        fs::create_dir_all(&root).unwrap();
        fs::write(root.join("Bookmarks"), "{}").unwrap();
        let profiles = || discover(temp.path(), temp.path());
        assert_eq!(profiles()[0].id, "Opera GX/Default");
        fs::create_dir(root.join("Default")).unwrap();
        fs::write(root.join("Default/History"), "").unwrap();
        assert_eq!(profiles().len(), 1);
        assert!(profiles()[0].history);
    }

    #[test]
    fn chromium_import_is_repeatable_and_does_not_modify_the_source() {
        let tmp = tempfile::tempdir().unwrap();
        let dir = tmp
            .path()
            .join("BraveSoftware/Brave-Browser/User Data/Profile 2");
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("Bookmarks"),r#"{"roots":{"other":{"children":[{"children":[{"name":"One","url":"https://one.test/"}]},{"url":"javascript:alert(1)"}]}}}"#).unwrap();
        let file = dir.join("History");
        Connection::open(&file).unwrap().execute_batch("CREATE TABLE urls(url,title,last_visit_time,visit_count,hidden);
          INSERT INTO urls VALUES('https://one.test/','Example',13344473600000000,4,0),('https://two.test/?token=secret','secret',13344473600000000,2,0),('http://hidden.test/','Hidden',13344473600000000,1,1)").unwrap();
        let before = fs::read(&file).unwrap();
        let recent = Recent::open(tmp.path().join("recent.json"));
        let source = || discover(tmp.path(), tmp.path()).pop().unwrap();
        assert_eq!(source().id, "Brave/Profile 2");
        let result = read(source(), true, true, &recent).unwrap();
        assert_eq!(result.bookmarks.len(), 1);
        assert_eq!(result.history, 1);
        assert_eq!(result.skipped, 2);
        assert_eq!(read(source(), false, true, &recent).unwrap().history, 0);
        let rows = serde_json::to_value(recent.list().unwrap()).unwrap();
        assert_eq!(rows[0]["time"], 1700000000000_i64);
        assert_eq!(rows[0]["visits"], 4);
        assert_eq!(before, fs::read(file).unwrap());
    }

    #[test]
    fn places_import_respects_selection_and_history_capacity() {
        let tmp = tempfile::tempdir().unwrap();
        let dir = tmp.path().join("zen/Profiles/test");
        fs::create_dir_all(&dir).unwrap();
        Connection::open(dir.join("places.sqlite"))
            .unwrap()
            .execute_batch(
                "
          CREATE TABLE moz_bookmarks(fk,title,type,dateAdded);
          CREATE TABLE moz_places(id,url,title,last_visit_date,visit_count,hidden);
          INSERT INTO moz_bookmarks VALUES(1,'Saved',1,1);
          INSERT INTO moz_places VALUES(1,'https://one.test/','One',1700000000000000,2,0);",
            )
            .unwrap();
        let recent = Recent::open(tmp.path().join("recent.json"));
        let source = || discover(tmp.path(), tmp.path()).pop().unwrap();
        let marks = read(source(), true, false, &recent).unwrap();
        assert_eq!(marks.bookmarks[0].title, "Saved");
        assert!(recent.list().unwrap().is_empty());
        let pages = read(source(), false, true, &recent).unwrap();
        assert_eq!(pages.history, 1);
        assert!(pages.bookmarks.is_empty());
        assert_eq!(
            serde_json::to_value(recent.list().unwrap()).unwrap()[0]["time"],
            1700000000000_i64
        );
        let more = (0..300)
            .map(|i| (format!("https://other.test/{i}"), String::new(), 1, 1))
            .collect();
        assert_eq!(recent.import(more).unwrap(), 249);
        assert_eq!(recent.list().unwrap().len(), 250);
    }
}
