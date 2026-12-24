use std::{
    fs,
    io::{self, Write},
    path::{Path, PathBuf},
    sync::Mutex,
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;
use uuid::Uuid;

const LIMIT: u64 = 1024 * 1024;
const RETAIN: u64 = 30 * 86_400_000;

pub struct Notes(pub Mutex<PathBuf>);

mod catalog;
pub(crate) use catalog::{Catalog, catalog, restore_catalog, snapshot_catalog};

#[derive(serde::Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Action {
    List,
    Save {
        id: String,
        previous: Option<String>,
        text: String,
    },
    Pin {
        id: String,
        pinned: bool,
    },
    Trash {
        id: String,
    },
    Restore {
        id: String,
    },
    Delete {
        id: String,
    },
    Reveal {
        id: Option<String>,
    },
}

#[derive(serde::Serialize)]
pub struct Note {
    id: String,
    text: Option<String>,
    modified: u64,
    pinned: bool,
    deleted: Option<u64>,
}

#[derive(serde::Serialize, serde::Deserialize)]
pub(crate) struct SavedNote {
    id: String,
    text: String,
    modified: u64,
    pinned: bool,
}

pub(crate) fn snapshot(root: &Path, budget: &mut usize) -> io::Result<Vec<SavedNote>> {
    match root.symlink_metadata() {
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(vec![]),
        Err(e) => return Err(e),
        Ok(meta) if !meta.is_dir() => return Err(io::Error::other("Invalid Notes folder.")),
        _ => {}
    }
    let mut saved = vec![];
    for (id, path, deleted) in files(root)? {
        if deleted.is_some() {
            continue;
        }
        let text = read(&path)?;
        *budget = budget
            .checked_sub(text.len())
            .ok_or_else(|| io::Error::other("Notes exceed the backup size limit."))?;
        saved.push(SavedNote {
            modified: millis(path.metadata()?.modified()?),
            pinned: root.join(format!("{id}.pin")).is_file(),
            id,
            text,
        });
    }
    saved.sort_by(|a, b| a.id.cmp(&b.id));
    Ok(saved)
}

// Only write into the newly staged profile. Never use a supplied file path.
pub(crate) fn restore_saved(root: &Path, notes: Vec<SavedNote>) -> io::Result<()> {
    if notes.is_empty() {
        return Ok(());
    }
    fs::create_dir_all(root)?;
    for note in notes {
        if !valid(&note.id) || note.text.len() as u64 > LIMIT {
            return Err(io::Error::other("Invalid note in backup."));
        }
        let modified = UNIX_EPOCH
            .checked_add(std::time::Duration::from_millis(note.modified))
            .filter(|_| note.modified <= 253402300799999)
            .ok_or_else(|| io::Error::other("Invalid note date."))?;
        let mut file = fs::File::create_new(root.join(format!("{}.md", note.id)))?;
        file.write_all(note.text.as_bytes())?;
        file.set_modified(modified)?;
        if note.pinned {
            fs::File::create_new(root.join(format!("{}.pin", note.id)))?;
        }
    }
    Ok(())
}

fn millis(time: SystemTime) -> u64 {
    time.duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

fn valid(id: &str) -> bool {
    Uuid::parse_str(id).is_ok_and(|value| value.to_string() == id)
}

fn read(path: &Path) -> io::Result<String> {
    let info = path.symlink_metadata()?;
    if !info.is_file() || info.len() > LIMIT {
        return Err(io::Error::other(
            "Only plain Markdown files up to 1 MiB can be edited.",
        ));
    }
    fs::read_to_string(path)
}

fn entry(root: &Path, path: &Path, id: &str, deleted: Option<u64>) -> io::Result<Note> {
    Ok(Note {
        id: id.into(),
        modified: millis(path.metadata()?.modified()?),
        pinned: root.join(format!("{id}.pin")).is_file(),
        deleted,
        text: read(path).ok(),
    })
}

fn files(root: &Path) -> io::Result<Vec<(String, PathBuf, Option<u64>)>> {
    let mut paths = vec![];
    for item in root.read_dir()? {
        let item = item?;
        let path = item.path();
        if !item.file_type()?.is_file()
            || path.extension().and_then(|ext| ext.to_str()) != Some("md")
        {
            continue;
        }
        let Some(name) = path.file_stem().and_then(|s| s.to_str()) else {
            continue;
        };
        let (id, deleted) = if let Some((id, stamp)) = name.split_once(".deleted-") {
            let Ok(when) = stamp.parse::<u64>() else {
                continue;
            };
            (id, Some(when))
        } else {
            (name, None)
        };
        if valid(id) {
            paths.push((id.to_owned(), path, deleted));
        }
    }
    Ok(paths)
}

fn save(root: &Path, id: &str, previous: Option<&str>, text: &str) -> io::Result<Note> {
    if !valid(id) || text.len() as u64 > LIMIT {
        return Err(io::Error::other(
            "Use a valid note ID and at most 1 MiB of text.",
        ));
    }
    let path = root.join(format!("{id}.md"));
    let mut temp = tempfile::NamedTempFile::new_in(root)?;
    temp.write_all(text.as_bytes())?;
    temp.as_file().sync_all()?;
    if let Some(old) = previous {
        if read(&path)? != old {
            return Err(io::Error::other("conflict"));
        }
        temp.persist(&path).map_err(|err| err.error)?;
    } else {
        temp.persist_noclobber(&path).map_err(|err| err.error)?;
    }
    entry(root, &path, id, None)
}

fn apply(root: &Path, action: Action, app: Option<&AppHandle>) -> io::Result<Vec<Note>> {
    fs::create_dir_all(root)?;
    if !root.symlink_metadata()?.is_dir() {
        return Err(io::Error::other("Invalid notes folder."));
    }
    let now = millis(SystemTime::now());
    let key = match action {
        Action::List => {
            let mut notes = Vec::new();
            let mut expired = Vec::new();
            for (id, path, deleted) in files(root)? {
                if deleted.is_some_and(|when| now.saturating_sub(when) >= RETAIN) {
                    fs::remove_file(path)?;
                    let _ = fs::remove_file(root.join(format!("{id}.pin")));
                    expired.push(id);
                    continue;
                }
                notes.push(entry(root, &path, &id, deleted)?);
            }
            catalog::forget(root, &expired)?;
            return Ok(notes);
        }
        Action::Save { id, previous, text } => {
            return Ok(vec![save(root, &id, previous.as_deref(), &text)?]);
        }
        Action::Reveal { id: None } => {
            app.unwrap()
                .opener()
                .open_path(root.to_string_lossy(), None::<&str>)
                .map_err(io::Error::other)?;
            return Ok(vec![]);
        }
        Action::Pin { ref id, .. }
        | Action::Trash { ref id }
        | Action::Restore { ref id }
        | Action::Delete { ref id }
        | Action::Reveal { id: Some(ref id) } => id,
    };
    let (id, path, deleted) = files(root)?
        .into_iter()
        .find(|(id, _, _)| id == key)
        .ok_or_else(|| io::Error::other("Note no longer exists."))?;
    let pin = root.join(format!("{id}.pin"));
    let (dest, stamp) = match action {
        Action::Pin { pinned, .. } if deleted.is_none() => {
            if pinned {
                fs::File::create_new(&pin)?;
            } else {
                fs::remove_file(pin)?;
            }
            return Ok(vec![entry(root, &path, &id, None)?]);
        }
        Action::Trash { .. } if deleted.is_none() => {
            (root.join(format!("{id}.deleted-{now}.md")), Some(now))
        }
        Action::Restore { .. } if deleted.is_some() => (root.join(format!("{id}.md")), None),
        Action::Delete { .. } if deleted.is_some() => {
            fs::remove_file(path)?;
            let _ = fs::remove_file(pin);
            catalog::forget(root, &[id])?;
            return Ok(vec![]);
        }
        Action::Reveal { .. } => {
            app.unwrap()
                .opener()
                .reveal_item_in_dir(path)
                .map_err(io::Error::other)?;
            return Ok(vec![]);
        }
        _ => {
            return Err(io::Error::other(
                "Note changed. Reopen Notes and try again.",
            ));
        }
    };
    if dest.try_exists()? {
        return Err(io::Error::other("Another file already exists here."));
    }
    fs::rename(path, &dest)?;
    Ok(vec![entry(root, &dest, &id, stamp)?])
}

pub fn run(app: &AppHandle, state: &Notes, action: Action) -> Result<Vec<Note>, String> {
    let folder = state.0.lock().map_err(|e| e.to_string())?;
    apply(&folder, action, Some(app)).map_err(|err| err.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn markdown_stays_local_and_detects_external_changes() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        let id = Uuid::new_v4().to_string();
        assert!(save(root, "../other", None, "").is_err());
        save(root, &id, None, "# Test").unwrap();
        assert!(save(root, &id, None, "duplicate").is_err());
        save(root, &id, Some("# Test"), "# Edited").unwrap();
        fs::write(root.join(format!("{id}.md")), "external").unwrap();
        assert_eq!(
            save(root, &id, Some("# Edited"), "mine")
                .err()
                .unwrap()
                .to_string(),
            "conflict"
        );
        assert_eq!(
            apply(root, Action::List, None).unwrap()[0].text.as_deref(),
            Some("external")
        );
    }

    #[test]
    fn only_deleted_notes_can_be_purged() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        let id = Uuid::new_v4().to_string();
        let run = |action| apply(root, action, None);
        save(root, &id, None, "text").unwrap();
        assert!(run(Action::Delete { id: id.clone() }).is_err());
        run(Action::Pin {
            id: id.clone(),
            pinned: true,
        })
        .unwrap();
        assert!(
            run(Action::Trash { id: id.clone() }).unwrap()[0]
                .deleted
                .is_some()
        );
        assert!(run(Action::Restore { id: id.clone() }).unwrap()[0].pinned);
        run(Action::Trash { id: id.clone() }).unwrap();
        run(Action::Delete { id: id.clone() }).unwrap();
        fs::write(root.join(format!("{id}.deleted-1.md")), "old").unwrap();
        fs::write(root.join("mine.md"), "other").unwrap();
        assert!(run(Action::List).unwrap().is_empty());
        assert!(root.join("mine.md").exists());
        assert!(!root.join(format!("{id}.deleted-1.md")).exists());
    }
}
