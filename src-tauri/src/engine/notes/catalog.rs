use super::{Notes, SavedNote, files, valid};
use serde::{Deserialize, Serialize};
use std::{
    collections::BTreeMap,
    fs,
    io::{self, Write},
    path::Path,
};

const NAME: &str = "organization.json";
const MAX_BYTES: u64 = 4 * 1024 * 1024;

#[derive(Serialize, Deserialize, Default)]
pub(crate) struct Catalog {
    revision: u64,
    folders: BTreeMap<String, Folder>,
    entries: BTreeMap<String, Entry>,
}

#[derive(Serialize, Deserialize)]
struct Folder {
    name: String,
    parent: String,
}

#[derive(Serialize, Deserialize)]
struct Entry {
    folder: String,
    tags: Vec<String>,
    status: String,
}

fn invalid() -> io::Error {
    io::Error::other("Invalid note folder, tag or status.")
}

impl Catalog {
    fn validate(&self) -> io::Result<()> {
        if self.folders.len() > 10000 || self.entries.len() > 50000 {
            return Err(invalid());
        }
        for (id, folder) in &self.folders {
            if !valid(id) || folder.name.trim().is_empty() || folder.name.chars().count() > 80 {
                return Err(invalid());
            }
            let mut depth = 0;
            let mut next = id.as_str();
            while !next.is_empty() {
                if depth >= 64 {
                    return Err(invalid());
                }
                depth += 1;
                next = &self.folders.get(next).ok_or_else(invalid)?.parent;
            }
        }
        for (id, entry) in &self.entries {
            if !valid(id)
                || (!entry.folder.is_empty() && !self.folders.contains_key(&entry.folder))
                || !matches!(
                    entry.status.as_str(),
                    "" | "Active" | "On hold" | "Completed" | "Dropped"
                )
                || entry.tags.len() > 32
                || entry
                    .tags
                    .iter()
                    .any(|s| s.trim().is_empty() || s.chars().count() > 40)
            {
                return Err(invalid());
            }
        }
        Ok(())
    }
}

fn load(root: &Path) -> io::Result<Catalog> {
    match root.symlink_metadata() {
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Catalog::default()),
        Err(e) => return Err(e),
        Ok(m) if !m.is_dir() => return Err(invalid()),
        _ => {}
    }
    let path = root.join(NAME);
    match path.symlink_metadata() {
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Catalog::default()),
        Err(e) => return Err(e),
        Ok(m) if !m.is_file() || m.len() > MAX_BYTES => return Err(invalid()),
        _ => {}
    }
    let data: Catalog = serde_json::from_slice(&fs::read(path)?)?;
    data.validate()?;
    Ok(data)
}

fn write(root: &Path, data: &Catalog) -> io::Result<()> {
    data.validate()?;
    let bytes = serde_json::to_vec(data)?;
    if bytes.len() as u64 > MAX_BYTES {
        return Err(io::Error::other("Notes organization exceeds 4 MiB."));
    }
    fs::create_dir_all(root)?;
    let mut temp = tempfile::NamedTempFile::new_in(root)?;
    temp.write_all(&bytes)?;
    temp.as_file().sync_all()?;
    temp.persist(root.join(NAME)).map_err(|e| e.error)?;
    Ok(())
}

pub(crate) fn catalog(state: &Notes, update: Option<Catalog>) -> io::Result<Catalog> {
    let root = state
        .0
        .lock()
        .map_err(|_| io::Error::other("Notes unavailable."))?;
    let current = load(&root)?;
    let Some(mut data) = update else {
        return Ok(current);
    };
    if data.revision != current.revision {
        return Err(io::Error::other(
            "Notes changed elsewhere. Reopen Notes and try again.",
        ));
    }
    data.revision = current.revision.checked_add(1).ok_or_else(invalid)?;
    write(&root, &data)?;
    Ok(data)
}

pub(super) fn forget(root: &Path, ids: &[String]) -> io::Result<()> {
    if ids.is_empty() {
        return Ok(());
    }
    let mut data = load(root)?;
    let before = data.entries.len();
    for id in ids {
        data.entries.remove(id);
    }
    if before != data.entries.len() {
        data.revision = data.revision.checked_add(1).ok_or_else(invalid)?;
        write(root, &data)?;
    }
    Ok(())
}

pub(crate) fn snapshot_catalog(root: &Path, budget: &mut usize) -> io::Result<Option<Catalog>> {
    let mut data = load(root)?;
    if data.entries.is_empty() && data.folders.is_empty() {
        return Ok(None);
    }
    let active: std::collections::HashSet<_> = files(root)?
        .into_iter()
        .filter(|(_, _, deleted)| deleted.is_none())
        .map(|(id, _, _)| id)
        .collect();
    data.entries.retain(|id, _| active.contains(id));
    *budget = budget
        .checked_sub(serde_json::to_vec(&data)?.len())
        .ok_or_else(invalid)?;
    Ok(Some(data))
}

pub(crate) fn restore_catalog(
    root: &Path,
    mut data: Catalog,
    notes: &[SavedNote],
) -> io::Result<()> {
    let ids: std::collections::HashSet<_> = notes.iter().map(|n| n.id.as_str()).collect();
    data.entries.retain(|id, _| ids.contains(id.as_str()));
    data.revision = 0;
    write(root, &data)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn catalog_survives_reopen_and_rejects_stale_or_cyclic_updates() {
        let tmp = tempfile::tempdir().unwrap();
        let root = tmp.path();
        let store = Notes(std::sync::Mutex::new(root.to_owned()));
        let mut data = Catalog::default();
        let parent = uuid::Uuid::new_v4().to_string();
        let child = uuid::Uuid::new_v4().to_string();
        data.folders.insert(
            parent.clone(),
            Folder {
                name: "Work".into(),
                parent: String::new(),
            },
        );
        data.folders.insert(
            child.clone(),
            Folder {
                name: "Plans".into(),
                parent: parent.clone(),
            },
        );
        let id = uuid::Uuid::new_v4().to_string();
        super::super::save(root, &id, None, "# Plan").unwrap();
        data.entries.insert(
            id.clone(),
            Entry {
                folder: child.clone(),
                tags: vec!["work".into()],
                status: "Active".into(),
            },
        );
        catalog(&store, Some(data)).unwrap();
        let mut loaded = catalog(&store, None).unwrap();
        assert_eq!(loaded.entries[&id].folder, child);
        assert!(catalog(&store, Some(Catalog::default())).is_err());
        loaded.folders.get_mut(&parent).unwrap().parent = child;
        assert!(catalog(&store, Some(loaded)).is_err());
        let mut budget = 100000;
        let snapshot = snapshot_catalog(root, &mut budget).unwrap().unwrap();
        let notes = super::super::snapshot(root, &mut budget).unwrap();
        let other = root.join("restored");
        restore_catalog(&other, snapshot, &notes).unwrap();
        assert_eq!(load(&other).unwrap().entries[&id].tags, ["work"]);
        use super::super::{Action, apply};
        apply(root, Action::Trash { id: id.clone() }, None).unwrap();
        assert!(load(root).unwrap().entries.contains_key(&id));
        apply(root, Action::Delete { id }, None).unwrap();
        assert!(load(root).unwrap().entries.is_empty());
    }
}
