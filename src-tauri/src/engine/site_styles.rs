//! Custom styles are edited only by the shell. A website never chooses
//! which origin or profile is written, and previews never touch the disk.
use super::{layout::tab_label, runtime_profile, state};
use std::{collections::HashMap, fs, path::PathBuf, sync::Mutex};
use tauri::{Manager, Url, Webview};

type Styles = HashMap<String, String>;
pub(super) const MAX_BYTES: usize = 64 * 1024;

#[derive(serde::Deserialize)]
#[serde(tag = "action", rename_all = "camelCase")]
pub enum Edit {
    Read,
    Preview { css: String },
    Save { css: String },
    Cancel,
}

pub struct Store {
    path: PathBuf,
    regular: Mutex<Result<Styles, String>>,
    private: Mutex<Styles>,
    writer: Mutex<()>,
}

fn origin(url: &Url) -> Option<String> {
    matches!(url.scheme(), "http" | "https").then(|| url.origin().ascii_serialization())
}

pub(super) fn script(site: &str, css: Option<&str>, preview: bool) -> String {
    let args = serde_json::to_string(&(site, css, preview)).unwrap();
    format!("({})(...{args})", include_str!("site_style.js"))
}

impl Store {
    pub fn open(path: PathBuf) -> Self {
        let styles = match fs::read(&path) {
            Ok(bytes) => serde_json::from_slice(&bytes)
                .map_err(|_| "Could not read saved site styles.".to_string()),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Styles::new()),
            Err(e) => Err(format!("Could not read site styles: {e}")),
        };
        Self {
            path,
            regular: Mutex::new(styles),
            private: Mutex::default(),
            writer: Mutex::new(()),
        }
    }

    pub(super) fn sites(&self) -> Result<Vec<String>, String> {
        let data = self.regular.lock().unwrap();
        Ok(data
            .as_ref()
            .map_err(Clone::clone)?
            .keys()
            .cloned()
            .collect())
    }

    pub(super) fn get(&self, site: &str, private: bool) -> Result<Option<String>, String> {
        if private {
            return Ok(self.private.lock().unwrap().get(site).cloned());
        }
        Ok(self
            .regular
            .lock()
            .unwrap()
            .as_ref()
            .map_err(Clone::clone)?
            .get(site)
            .cloned())
    }

    pub fn apply(&self, page: &Webview, url: &Url, private: bool) {
        let Some(site) = origin(url) else {
            return;
        };
        if let Ok(Some(css)) = self.get(&site, private) {
            let _ = page.eval(script(&site, Some(&css), false));
        }
    }

    pub fn clear_private(&self) {
        self.private.lock().unwrap().clear();
    }

    pub(super) fn save(&self, site: &str, private: bool, css: &str) -> Result<(), String> {
        let update = |styles: &mut Styles| {
            if css.is_empty() {
                styles.remove(site);
            } else {
                styles.insert(site.into(), css.into());
            }
        };
        if private {
            update(&mut self.private.lock().unwrap());
            return Ok(());
        }
        // Keep the navigation read lock free while writing the new file.
        let _writer = self.writer.lock().unwrap();
        let mut next = self.regular.lock().unwrap().clone()?;
        update(&mut next);
        let tmp = self.path.with_extension("json.tmp");
        let bytes = serde_json::to_vec(&next).map_err(|e| e.to_string())?;
        fs::write(&tmp, bytes)
            .and_then(|_| fs::rename(tmp, &self.path))
            .map_err(|e| format!("Could not save site style: {e}"))?;
        *self.regular.lock().unwrap() = Ok(next);
        Ok(())
    }
}

pub async fn edit(
    shell: Webview,
    id: u32,
    site: String,
    private: bool,
    edit: Edit,
) -> Result<String, String> {
    if shell.label() != "main" {
        return Err("Use the browser toolbar".into());
    }
    let app = shell.app_handle();
    let page = app.get_webview(&tab_label(id)).ok_or("Page closed")?;
    if matches!(edit, Edit::Cancel) {
        // Cleanup can arrive after the active tab or session has changed.
        page.eval(script(&site, None, false))
            .map_err(|e| e.to_string())?;
        return Ok(String::new());
    }
    let scope = runtime_profile::scope(app);
    if state::active_id(app) != Some(id) || state::private(app, id) != private {
        return Err("Tab changed".into());
    }
    // Preview has a document-side origin guard. Only check the native URL
    // on open and save to avoid a synchronous WebView call on each edit.
    if !matches!(edit, Edit::Preview { .. })
        && origin(&page.url().map_err(|e| e.to_string())?).as_ref() != Some(&site)
    {
        return Err("Open the style editor again on this website.".into());
    }
    let (css, preview) = match edit {
        Edit::Read => return Ok(scope.styles.get(&site, private)?.unwrap_or_default()),
        Edit::Preview { css } => (css, true),
        Edit::Save { css } => (css, false),
        Edit::Cancel => unreachable!(),
    };
    if css.len() > MAX_BYTES {
        return Err("Site styles can be up to 64 KB.".into());
    }
    let js = script(&site, Some(&css), preview);
    if !preview {
        if private {
            scope.styles.save(&site, true, &css)?;
        } else {
            let store = scope.styles.clone();
            let key = site.clone();
            tauri::async_runtime::spawn_blocking(move || store.save(&key, false, &css))
                .await
                .map_err(|e| e.to_string())??;
        }
        if !std::sync::Arc::ptr_eq(&scope, &runtime_profile::scope(app)) {
            return Ok(String::new());
        }
        // Only a save or reset updates other open tabs on the same site.
        for tab in state::tabs(app)? {
            if tab.id != id
                && tab.private == private
                && tab.url.starts_with(&site)
                && Url::parse(&tab.url)
                    .ok()
                    .and_then(|url| origin(&url))
                    .as_ref()
                    == Some(&site)
                && let Some(other) = app.get_webview(&tab_label(tab.id))
            {
                let _ = other.eval(&js);
            }
        }
    }
    page.eval(js).map_err(|e| e.to_string())?;
    Ok(String::new())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn styles_follow_origins_and_reset_across_restarts() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("site-styles.json");
        let site = |url| origin(&Url::parse(url).unwrap()).unwrap();
        let key = site("https://example.org/a?private=abc");
        let css = "body { color: maroon }";
        let store = Store::open(file.clone());
        store.save(&key, false, css).unwrap();
        let next = Store::open(file.clone());
        assert_eq!(
            next.get(&site("https://example.org/b"), false)
                .unwrap()
                .as_deref(),
            Some(css)
        );
        for other in [
            "http://example.org",
            "https://www.example.org",
            "https://example.org:8443",
        ] {
            assert!(next.get(&site(other), false).unwrap().is_none());
        }
        assert!(origin(&Url::parse("micro://settings").unwrap()).is_none());
        next.save(&key, false, "").unwrap();
        assert!(Store::open(file).get(&key, false).unwrap().is_none());
    }

    #[test]
    fn private_sessions_and_profiles_are_isolated() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("profile-a.json");
        let store = Store::open(file.clone());
        let key = "https://example.org";
        store.save(key, false, "p{}").unwrap();
        assert!(store.get(key, true).unwrap().is_none());
        store.save(key, true, "h1{}").unwrap();
        assert!(!fs::read_to_string(file).unwrap().contains("h1"));
        assert_eq!(store.get(key, true).unwrap().unwrap(), "h1{}");
        store.clear_private();
        assert!(store.get(key, true).unwrap().is_none());
        assert_eq!(store.get(key, false).unwrap().unwrap(), "p{}");
        assert!(
            Store::open(dir.path().join("profile-b.json"))
                .get(key, false)
                .unwrap()
                .is_none()
        );
    }

    #[test]
    fn save_error_preserves_previous_style() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("site-styles.json");
        let store = Store::open(file.clone());
        store.save("https://example.org", false, "a{}").unwrap();
        fs::create_dir(file.with_extension("json.tmp")).unwrap();
        assert!(store.save("https://example.org", false, "").is_err());
        assert_eq!(
            store.get("https://example.org", false).unwrap().unwrap(),
            "a{}"
        );
    }
}
