//! Per-profile rules. Web content can only edit the page selected by a shell
//! command. The page never chooses a storage key or supplies executable CSS.
use std::{
    collections::HashMap,
    fs,
    path::PathBuf,
    sync::{Arc, Mutex},
};
use tauri::{AppHandle, Manager, Url, Webview};

use super::layout::tab_label;

type Rules = HashMap<String, Vec<Rule>>;

// Keep existing hidden selectors as plain strings in the profile. A move is
// independent so hiding and unhiding a moved element preserves its position.
#[derive(Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(untagged)]
pub enum Rule {
    Hide(String),
    Move {
        selector: String,
        x: i32,
        y: i32,
        inline: bool,
    },
}

impl Rule {
    pub(super) fn valid(&self) -> bool {
        match self {
            Self::Hide(selector) => valid(selector),
            Self::Move { selector, x, y, .. } => {
                valid(selector) && x.unsigned_abs() <= 100_000 && y.unsigned_abs() <= 100_000
            }
        }
    }
}
pub(super) const MAX_RULES: usize = 256;
const MAX_SELECTOR: usize = 1024;

#[derive(Default)]
struct View {
    channel: String,
    private: bool,
    applied: Option<String>,
    edit: Option<(String, String)>,
}

#[derive(Default)]
struct State {
    regular: Rules,
    private: Rules,
    views: HashMap<u32, View>,
}

pub struct Hidden {
    path: PathBuf,
    state: Mutex<State>,
    writer: Mutex<()>,
}

fn key(url: &Url) -> String {
    format!("{}{}", url.origin().ascii_serialization(), url.path())
}

// The picker generates a single path, using only simple identifiers, direct
// children and numeric positions. No strings, lists, URLs or declarations.
fn valid(selector: &str) -> bool {
    if selector.is_empty() || selector.len() > MAX_SELECTOR {
        return false;
    }
    selector.split('>').all(|part| {
        let name = if let Some((name, position)) = part.split_once(":nth-of-type(") {
            if !position
                .strip_suffix(')')
                .is_some_and(|n| n.parse::<u32>().is_ok_and(|i| i > 0))
            {
                return false;
            }
            name
        } else {
            part
        };
        let mut fields = name.split(['.', '#']);
        let identifier = |s: &str| {
            let mut bytes = s.bytes();
            bytes
                .next()
                .is_some_and(|c| c.is_ascii_alphabetic() || c == b'_')
                && bytes.all(|c| c.is_ascii_alphanumeric() || matches!(c, b'_' | b'-'))
        };
        identifier(fields.next().unwrap())
            && fields.next().is_none_or(identifier)
            && fields.next().is_none()
    })
}

fn script(path: &str, rules: &[Rule]) -> String {
    let code = include_str!("hidden_rules.js");
    let args = serde_json::to_string(&(path, rules)).unwrap();
    format!("({code})(...{args})")
}

impl Hidden {
    pub fn open(path: PathBuf) -> Self {
        let mut regular: Rules = fs::read(&path)
            .ok()
            .and_then(|bytes| serde_json::from_slice(&bytes).ok())
            .unwrap_or_default();
        regular.retain(|_, rules| {
            rules.truncate(MAX_RULES);
            rules.retain(Rule::valid);
            !rules.is_empty()
        });
        Self {
            path,
            state: Mutex::new(State {
                regular,
                ..State::default()
            }),
            writer: Mutex::new(()),
        }
    }

    pub fn connect(&self, id: u32, channel: String, private: bool) {
        self.state.lock().unwrap().views.insert(
            id,
            View {
                channel,
                private,
                ..View::default()
            },
        );
    }

    pub fn navigating(&self, id: u32) {
        if let Some(view) = self.state.lock().unwrap().views.get_mut(&id) {
            view.edit = None;
            view.applied = None;
        }
    }

    pub fn disconnect(&self, id: u32) {
        self.state.lock().unwrap().views.remove(&id);
    }

    pub fn clear_private(&self) {
        self.state.lock().unwrap().private.clear();
    }

    // No injected script on pages with no rules. Recheck after loading for
    // inline !important styles that arrived after the first navigation event.
    pub fn navigation(&self, id: u32, url: &Url, finished: bool) -> Option<String> {
        let mut state = self.state.lock().ok()?;
        let State {
            views,
            regular,
            private,
        } = &mut *state;
        let view = views.get_mut(&id)?;
        let rules = if view.private { private } else { regular };
        if rules.is_empty() && view.applied.is_none() && view.edit.is_none() {
            return None;
        }
        let path = key(url);
        if let Some((_, active)) = &view.edit {
            if *active == path {
                return None;
            }
            view.edit = None;
            view.applied = None;
            if !rules.contains_key(&path) {
                return Some(script(&path, &[]));
            }
        }
        let found = rules.get(&path);
        if !finished && view.applied.as_ref() == Some(&path) {
            return None;
        }
        let previous = view.applied.take();
        view.applied = found.map(|_| path.clone());
        if found.is_none() && previous.is_none() {
            return None;
        }
        Some(script(&path, found.map(Vec::as_slice).unwrap_or_default()))
    }

    pub fn picker(&self, id: u32, url: &Url, review: bool) -> Result<String, String> {
        let mut state = self.state.lock().map_err(|e| e.to_string())?;
        let State {
            views,
            regular,
            private,
        } = &mut *state;
        let view = views.get_mut(&id).ok_or("Page closed")?;
        let path = key(url);
        let nonce = uuid::Uuid::new_v4().to_string();
        view.edit = Some((nonce.clone(), path.clone()));
        let rules = if view.private { private } else { regular };
        let initial = script(
            &path,
            rules.get(&path).map(Vec::as_slice).unwrap_or_default(),
        );
        let picker = include_str!("hide_elements.js");
        let token = &view.channel;
        #[cfg(windows)]
        let transport = include_str!("webview2_transport.js");
        #[cfg(not(windows))]
        let transport = "const send = action => window.location.href='https://micro.internal/'+token+'/?action='+encodeURIComponent(action)";
        Ok(format!(
            r#"(() => {{
            const token = "{token}";
            {transport}
            const rules = {initial};
            if (rules) ({picker})({review}, rules, change => send("hide-rule:{nonce}:" + change));
        }})()"#
        ))
    }

    fn change(&self, id: u32, message: &str) -> Option<(bool, Vec<u32>, String)> {
        let (nonce, change) = message.split_once(':')?;
        let mut state = self.state.lock().ok()?;
        let State {
            views,
            regular,
            private,
        } = &mut *state;
        let view = views.get_mut(&id)?;
        let (expected, path) = view.edit.as_ref()?;
        if expected != nonce {
            return None;
        }
        if change == "done" {
            view.edit = None;
            return None;
        }
        let path = path.clone();
        let is_private = view.private;
        let rules = if is_private { private } else { regular };
        if change == "clear" {
            rules.remove(&path)?;
        } else if let Some(json) = change.strip_prefix('@') {
            let item = serde_json::from_str::<Rule>(json).ok()?;
            let Rule::Move { selector, .. } = &item else {
                return None;
            };
            if !item.valid() {
                return None;
            }
            let list = rules.entry(path.clone()).or_default();
            list.retain(|r| !matches!(r, Rule::Move { selector: old, .. } if old == selector));
            if list.len() >= MAX_RULES {
                return None;
            }
            list.push(item);
        } else if let Some(selector) = change.strip_prefix('+') {
            if !valid(selector) {
                return None;
            }
            let list = rules.entry(path.clone()).or_default();
            if list.len() >= MAX_RULES
                || list
                    .iter()
                    .any(|r| matches!(r, Rule::Hide(s) if s == selector))
            {
                return None;
            }
            list.push(Rule::Hide(selector.to_string()));
        } else {
            let list = rules.get_mut(&path)?;
            let index = list.iter().position(|rule| match rule {
                Rule::Hide(s) => change.strip_prefix('-') == Some(s.as_str()),
                Rule::Move { selector, .. } => change.strip_prefix('~') == Some(selector.as_str()),
            })?;
            list.remove(index);
            if list.is_empty() {
                rules.remove(&path);
            }
        }
        view.applied = rules.contains_key(&path).then(|| path.clone());
        let others: Vec<_> = views
            .iter_mut()
            .filter_map(|(&other, candidate)| {
                if other != id
                    && candidate.private == is_private
                    && candidate.applied.as_ref() == Some(&path)
                {
                    candidate.applied = rules.contains_key(&path).then(|| path.clone());
                    Some(other)
                } else {
                    None
                }
            })
            .collect();
        let js = if others.is_empty() {
            String::new()
        } else {
            script(
                &path,
                rules.get(&path).map(Vec::as_slice).unwrap_or_default(),
            )
        };
        Some((!is_private, others, js))
    }

    pub(super) fn inspect<T>(&self, read: impl FnOnce(&Rules) -> T) -> T {
        read(&self.state.lock().unwrap().regular)
    }

    // Write a new snapshot on the worker thread. Only commit if the picker
    // has not changed any of the rules while the file was being written.
    pub(super) fn restore(
        &self,
        site: &str,
        single: Option<(&str, &Rule)>,
    ) -> Result<Vec<(u32, String)>, String> {
        let _writer = self.writer.lock().unwrap();
        let before = self.inspect(Clone::clone);
        let mut next = before.clone();
        let prefix = format!("{site}/");
        if let Some((path, rule)) = single {
            let list = next
                .get_mut(path)
                .filter(|_| path.starts_with(&prefix))
                .ok_or("This page has no saved changes. Refresh the list.")?;
            let index = list
                .iter()
                .position(|item| item == rule)
                .ok_or("This change is no longer saved. Refresh the list.")?;
            list.remove(index);
            if list.is_empty() {
                next.remove(path);
            }
        } else {
            next.retain(|path, _| !path.starts_with(&prefix));
            if next.len() == before.len() {
                return Ok(Vec::new());
            }
        }
        let tmp = self.path.with_extension("json.tmp");
        let bytes = serde_json::to_vec(&next).map_err(|e| e.to_string())?;
        fs::write(&tmp, bytes).map_err(|e| format!("Could not save page changes: {e}"))?;
        let mut state = self.state.lock().unwrap();
        if state.regular != before {
            return Err("Page changes were edited. Refresh the list and try again.".into());
        }
        fs::rename(tmp, &self.path).map_err(|e| format!("Could not save page changes: {e}"))?;
        state.regular = next;
        let State { views, regular, .. } = &mut *state;
        Ok(views
            .iter_mut()
            .filter_map(|(&id, view)| {
                if view.private {
                    return None;
                }
                let path = view
                    .edit
                    .as_ref()
                    .map(|(_, path)| path)
                    .or(view.applied.as_ref())?;
                if before.get(path) == regular.get(path) {
                    return None;
                }
                let js = script(
                    path,
                    regular.get(path).map(Vec::as_slice).unwrap_or_default(),
                );
                view.applied = regular.contains_key(path).then(|| path.clone());
                view.edit = None;
                Some((id, js))
            })
            .collect())
    }

    fn save(&self) -> std::io::Result<()> {
        let _writer = self.writer.lock().unwrap();
        let bytes = serde_json::to_vec(&self.state.lock().unwrap().regular)?;
        let tmp = self.path.with_extension("json.tmp");
        fs::write(&tmp, bytes)?;
        fs::rename(tmp, &self.path)
    }

    pub fn receive(self: &Arc<Self>, app: &AppHandle, id: u32, message: &str) {
        let Some((save, others, js)) = self.change(id, message) else {
            return;
        };
        if save {
            let store = self.clone();
            tauri::async_runtime::spawn_blocking(move || {
                if let Err(error) = store.save() {
                    eprintln!("Saving hidden elements: {error}");
                }
            });
        }
        for other in others {
            if let Some(page) = app.get_webview(&tab_label(other)) {
                let _ = page.eval(&js);
            }
        }
    }

    pub fn apply(&self, view: &Webview, id: u32, url: &Url) {
        if let Some(js) = self.navigation(id, url, true) {
            let _ = view.eval(js);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn start(store: &Hidden, id: u32, private: bool, url: &Url) -> String {
        store.connect(id, "test".into(), private);
        store.picker(id, url, false).unwrap();
        store.state.lock().unwrap().views[&id]
            .edit
            .as_ref()
            .unwrap()
            .0
            .clone()
    }

    #[test]
    fn hidden_rules_survive_restart_and_restore_by_origin_and_path() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("hidden-elements.json");
        let url = Url::parse("https://example.org/post?key=secret#read").unwrap();
        let store = Hidden::open(file.clone());
        let token = start(&store, 1, false, &url);
        let selector = "section#news>div.card:nth-of-type(2)";
        assert!(store.change(1, &format!("{token}:+{selector}")).unwrap().0);
        store.save().unwrap();
        assert!(!fs::read_to_string(&file).unwrap().contains("secret"));
        let reopened = Hidden::open(file.clone());
        reopened.connect(2, "test".into(), false);
        let page = url.join("/post?other").unwrap();
        assert!(
            reopened
                .navigation(2, &page, false)
                .unwrap()
                .contains(selector)
        );
        assert!(reopened.navigation(2, &page, false).is_none());
        let other = url.join("/other").unwrap();
        assert!(
            !reopened
                .navigation(2, &other, false)
                .unwrap()
                .contains(selector)
        );
        assert!(
            reopened
                .navigation(2, &url.join("//elsewhere.org/post").unwrap(), true)
                .is_none()
        );
        let token = start(&reopened, 2, false, &page);
        reopened.change(2, &format!("{token}:-{selector}")).unwrap();
        reopened.save().unwrap();
        assert!(Hidden::open(file).state.lock().unwrap().regular.is_empty());
    }

    #[test]
    fn moving_twice_replaces_the_position_and_restores_independently_of_hiding() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("hidden-elements.json");
        let url = Url::parse("https://example.org/").unwrap();
        fs::write(&file, r#"{"https://example.org/":["div#banner"]}"#).unwrap();
        let store = Hidden::open(file.clone());
        let token = start(&store, 2, false, &url);
        let edit = |data: &str| store.change(2, &format!("{token}:@{data}"));
        assert!(edit(r#"{"selector":"div,body","x":0,"y":1,"inline":false}"#).is_none());
        assert!(edit(r#"{"selector":"div","x":100001,"y":1,"inline":true}"#).is_none());
        for x in [40, -12] {
            let data = serde_json::json!({"selector":"div#banner", "x":x, "y":27, "inline":false});
            assert!(edit(&data.to_string()).unwrap().0);
        }
        store.save().unwrap();
        let reopened = Hidden::open(file.clone());
        let token = start(&reopened, 2, false, &url);
        assert!(matches!(
            reopened.state.lock().unwrap().regular[url.as_str()].as_slice(),
            [Rule::Hide(_), Rule::Move { x: -12, y: 27, .. }]
        ));
        reopened.change(2, &format!("{token}:~div#banner")).unwrap();
        reopened.save().unwrap();
        assert_eq!(
            fs::read_to_string(file).unwrap(),
            r#"{"https://example.org/":["div#banner"]}"#
        );
    }

    #[test]
    fn hidden_rules_are_private_and_require_an_active_picker() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("hidden-elements.json");
        let store = Hidden::open(file.clone());
        let url = Url::parse("https://example.org/").unwrap();
        let token = start(&store, 7, true, &url);
        assert!(store.change(7, "bad:+div").is_none());
        for invalid in [
            "div,body",
            "div#1",
            "div..card",
            "body{color:red}",
            "div:nth-of-type(0)",
            &"a".repeat(1025),
        ] {
            assert!(store.change(7, &format!("{token}:+{invalid}")).is_none());
        }
        assert!(!store.change(7, &format!("{token}:+div#private")).unwrap().0);
        store.navigating(7);
        assert!(store.change(7, &format!("{token}:clear")).is_none());
        assert!(
            store
                .navigation(7, &url, true)
                .unwrap()
                .contains("div#private")
        );
        store.connect(8, "test".into(), false);
        assert!(store.navigation(8, &url, true).is_none());
        store.save().unwrap();
        assert_eq!(fs::read_to_string(file).unwrap(), "{}");
        store.clear_private();
        store.navigating(7);
        assert!(store.navigation(7, &url, true).is_none());
    }
}
