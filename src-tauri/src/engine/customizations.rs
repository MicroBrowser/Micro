//! Settings reads a small index first, then the rules and CSS for one origin.
use super::{
    hidden::{Hidden, Rule},
    layout::tab_label,
    profiles, runtime_profile,
    site_styles::{self, Store},
    state,
};
use serde::{Deserialize, Serialize};
use std::{collections::BTreeMap, sync::Arc};
use tauri::{Manager, Url, Webview};

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Action {
    List,
    Inspect {
        site: String,
    },
    Restore {
        site: String,
        path: String,
        rule: Rule,
    },
    SaveCss {
        site: String,
        css: String,
    },
    Reset {
        site: String,
    },
}

#[derive(Default, Serialize)]
struct Counts {
    hidden: usize,
    moved: usize,
    css: bool,
}

#[derive(Serialize)]
struct Detail {
    site: String,
    pages: BTreeMap<String, Vec<Rule>>,
    css: Option<String>,
}

#[derive(Serialize)]
pub struct Snapshot {
    sites: BTreeMap<String, Counts>,
    detail: Option<Detail>,
}

fn snapshot(hidden: &Hidden, styles: &Store, selected: Option<&str>) -> Result<Snapshot, String> {
    let mut sites = BTreeMap::<String, Counts>::new();
    let mut pages = BTreeMap::new();
    hidden.inspect(|rules| {
        for (path, list) in rules {
            let Some((_, suffix)) = path.split_once("://") else {
                continue;
            };
            let Some((_, tail)) = suffix.split_once('/') else {
                continue;
            };
            let site = &path[..path.len() - tail.len() - 1];
            let counts = sites.entry(site.to_owned()).or_default();
            for item in list {
                match item {
                    Rule::Hide(_) => counts.hidden += 1,
                    Rule::Move { .. } => counts.moved += 1,
                }
            }
            if selected == Some(site) {
                pages.insert(path.clone(), list.clone());
            }
        }
    });
    for site in styles.sites()? {
        sites.entry(site).or_default().css = true;
    }
    let detail = if let Some(site) = selected.filter(|key| sites.contains_key(*key)) {
        Some(Detail {
            site: site.to_owned(),
            pages,
            css: styles.get(site, false)?,
        })
    } else {
        None
    };
    Ok(Snapshot { sites, detail })
}

fn check_site(site: &str) -> Result<(), String> {
    if !Url::parse(site).is_ok_and(|url| {
        matches!(url.scheme(), "https" | "http") && url.origin().ascii_serialization() == site
    }) {
        return Err("Choose a valid website.".into());
    }
    Ok(())
}

#[tauri::command]
pub async fn site_customizations(
    webview: Webview,
    owner: String,
    action: Action,
) -> Result<Snapshot, String> {
    if webview.label() != "main" {
        return Err("Open Settings in Micro.".into());
    }
    let app = webview.app_handle().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let scope = profiles::checked_scope(&app, Some(&owner))?;
        if state::tabs(&app)?.iter().any(|t| t.private) {
            return Err("Open Settings in a regular window.".into());
        }
        let hidden = &scope.hidden;
        let styles = &scope.styles;
        let site = match &action {
            Action::List => return snapshot(hidden, styles, None),
            Action::Inspect { site }
            | Action::Restore { site, .. }
            | Action::SaveCss { site, .. }
            | Action::Reset { site } => site,
        };
        check_site(site)?;
        let reset = matches!(action, Action::Reset { .. });
        let css = match &action {
            Action::SaveCss { css, .. } => {
                if css.len() > site_styles::MAX_BYTES {
                    return Err("Site styles can be up to 64 KB.".into());
                }
                Some(css.as_str())
            }
            Action::Reset { .. } if styles.get(site, false)?.is_some() => Some(""),
            _ => None,
        };
        let updates = match &action {
            Action::Restore { path, rule, .. } => hidden.restore(site, Some((path, rule)))?,
            Action::Reset { .. } => hidden.restore(site, None)?,
            _ => Vec::new(),
        };
        if !Arc::ptr_eq(&scope, &runtime_profile::scope(&app)) {
            return Err("The active profile changed.".into());
        }
        let mut missed = false;
        for (id, js) in updates {
            if let Some(view) = app.get_webview(&tab_label(id)) {
                missed |= view.eval(js).is_err();
            }
        }
        if let Some(css) = css {
            styles.save(site, false, css).map_err(|e| {
                if reset {
                    format!("Element changes cleared. Custom CSS is still saved. {e}")
                } else {
                    e
                }
            })?;
            if !Arc::ptr_eq(&scope, &runtime_profile::scope(&app)) {
                return Err("The active profile changed.".into());
            }
            let script = site_styles::script(site, Some(css), false);
            let prefix = format!("{site}/");
            for tab in state::tabs(&app)? {
                if !tab.private
                    && tab.url.starts_with(&prefix)
                    && let Some(view) = app.get_webview(&tab_label(tab.id))
                {
                    missed |= view.eval(&script).is_err();
                }
            }
        }
        if missed {
            return Err(
                "Changes saved. Reload any tabs still showing the previous version.".into(),
            );
        }
        snapshot(hidden, styles, Some(site))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn changes_are_independent_and_scoped_by_origin_and_page() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("hidden-elements.json");
        let css_file = dir.path().join("site-styles.json");
        let site = "https://example.org";
        let page = "https://example.org/post";
        let sibling = "https://example.org:8443";
        fs::write(&file,r#"{
            "https://example.org/post":["div#banner",{"selector":"div#banner","x":-9,"y":14,"inline":false}],
            "https://example.org/other":["header"],
            "https://example.org:8443/":["footer"]
        }"#).unwrap();
        let rules = Hidden::open(file.clone());
        let styles = Store::open(css_file.clone());
        styles.save(site, false, "body{}").unwrap();
        styles.save(sibling, false, "p{}").unwrap();
        styles.save("https://private.org", true, "a{}").unwrap();
        let index = snapshot(&rules, &styles, None).unwrap();
        assert!(index.detail.is_none());
        assert_eq!(index.sites.len(), 2);
        assert_eq!(index.sites[site].hidden, 2);
        assert_eq!(index.sites[site].moved, 1);
        let url = Url::parse(page).unwrap();
        for (id, private) in [(1, false), (2, false), (3, true)] {
            rules.connect(id, "token".into(), private);
            rules.navigation(id, &url, true);
        }
        rules.picker(2, &url, true).unwrap();
        let hidden = Rule::Hide("div#banner".into());
        assert!(rules.restore(sibling, Some((page, &hidden))).is_err());
        let updates = rules.restore(site, Some((page, &hidden))).unwrap();
        assert_eq!(updates.len(), 2);
        assert!(
            updates
                .iter()
                .all(|(id, js)| *id != 3 && js.contains("div#banner"))
        );
        assert!(rules.restore(site, Some((page, &hidden))).is_err());
        let detail = snapshot(&Hidden::open(file.clone()), &styles, Some(site))
            .unwrap()
            .detail
            .unwrap();
        assert_eq!(detail.pages.len(), 2);
        assert_eq!(detail.css.as_deref(), Some("body{}"));
        assert!(matches!(
            &detail.pages[page][..],
            [Rule::Move { x: -9, .. }]
        ));
        rules
            .restore(site, Some((page, &detail.pages[page][0])))
            .unwrap();
        styles.save(site, false, "").unwrap();
        assert_eq!(
            snapshot(&rules, &styles, None).unwrap().sites[site].hidden,
            1
        );
        rules.restore(site, None).unwrap();
        let after = snapshot(&Hidden::open(file), &Store::open(css_file), Some(site)).unwrap();
        assert!(after.detail.is_none());
        assert_eq!(after.sites.len(), 1);
        assert!(after.sites[sibling].css);
        assert_eq!(after.sites[sibling].hidden, 1);
    }

    #[test]
    fn rejected_resets_do_not_erase_rules() {
        for invalid in [
            "file:///",
            "https://example.org/path",
            "https://a@b.com",
            "https://example.org?query",
        ] {
            assert!(check_site(invalid).is_err());
        }
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("hidden-elements.json");
        fs::write(&file, r#"{"https://a.org/":["header"]}"#).unwrap();
        let rules = Hidden::open(file.clone());
        fs::create_dir(file.with_extension("json.tmp")).unwrap();
        assert!(rules.restore("https://a.org", None).is_err());
        assert_eq!(rules.inspect(|rules| rules.len()), 1);
        assert_eq!(Hidden::open(file).inspect(|rules| rules.len()), 1);
    }
}
