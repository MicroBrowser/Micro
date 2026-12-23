//! Preserve both sides of the current entry without loading background URLs.
//! Native entry identifiers expire with the view. Only web addresses and the
//! cursor are serialized. Never synthesize a form submission.
use super::{AppHandle, read_browser_store, with_browser_store};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use tauri::Url;

#[derive(Clone, Default, Serialize, Deserialize)]
pub(super) struct Journey {
    urls: Vec<String>,
    at: usize,
    #[serde(skip)]
    native: HashMap<i64, usize>,
    #[serde(skip)]
    adjacent: [Option<i64>; 2],
    #[serde(skip)]
    pending: Option<usize>,
    #[serde(skip)]
    blocked: bool,
    #[serde(skip)]
    verified: bool,
}

pub(super) fn safe(url: &str) -> bool {
    Url::parse(url).is_ok_and(|u| safe_page(&u, url))
}

fn safe_page(u: &Url, url: &str) -> bool {
    matches!(u.scheme(), "http" | "https")
        && u.host_str() != Some(crate::engine::constants::INTERNAL_HOST)
        && u.username().is_empty()
        && u.password().is_none()
        && url.len() <= 2048
        && !u.query_pairs().any(|(k, _)| {
            matches!(
                k.to_ascii_lowercase().as_str(),
                "token" | "access_token" | "code" | "key" | "password" | "session"
            )
        })
        && !url.contains("access_token=")
}

impl Journey {
    pub(super) fn without_webview(self) -> Self {
        Self {
            urls: self.urls,
            at: self.at,
            ..Self::default()
        }
    }

    pub(super) fn valid(&self, url: &str) -> bool {
        self.urls.get(self.at).is_some_and(|u| u == url) && self.urls.iter().all(|u| safe(u))
    }
    pub(super) fn flags(&self) -> Option<[bool; 2]> {
        (!self.blocked && !self.urls.is_empty())
            .then_some([self.at > 0, self.at + 1 < self.urls.len()])
    }
    fn record(&mut self, key: i64, url: String, adjacent: [Option<i64>; 2]) {
        if self.blocked {
            return;
        }
        if !safe(&url) {
            *self = Self {
                blocked: true,
                ..Self::default()
            };
            return;
        }
        // WebView2 can deliver the previous document's history event after
        // a second Back/Forward command. Do not consume its destination.
        if self.pending.is_some_and(|i| self.urls.get(i) != Some(&url)) {
            return;
        }
        if let Some(target) = self
            .pending
            .take()
            .or_else(|| self.native.get(&key).copied())
        {
            self.at = target;
            self.urls[target] = url;
        } else if self.native.is_empty() && self.urls.get(self.at) == Some(&url) {
            // A fresh native stack starts at the saved cursor.
        } else {
            self.urls.truncate(self.at + 1);
            self.native.retain(|_, i| *i <= self.at);
            self.at = self.urls.len();
            self.urls.push(url);
        }
        self.adjacent = adjacent;
        self.native.insert(key, self.at);
    }
    fn target(&mut self, delta: i32) -> Option<String> {
        let index = self.at.checked_add_signed(delta as isize)?;
        let url = self.urls.get(index)?;
        let native = self.adjacent[usize::from(delta > 0)].and_then(|id| self.native.get(&id));
        if native == Some(&index) {
            return None;
        }
        self.at = index;
        self.pending = Some(index);
        Some(url.clone())
    }
}
pub fn clear(app: &AppHandle) -> Result<(), String> {
    with_browser_store(app, |s| {
        s.journeys.clear();
        for t in &s.tabs {
            s.journeys.insert(
                t.id,
                Journey {
                    blocked: true,
                    ..Default::default()
                },
            );
        }
    })
}
pub fn replayable(app: &AppHandle, id: u32, url: &str) -> bool {
    read_browser_store(app, |s| {
        s.journeys.get(&id).is_some_and(|h| {
            h.verified
                && !h.blocked
                && h.pending.is_none()
                && h.urls.get(h.at).is_some_and(|u| u == url)
        })
    })
    .unwrap_or(false)
}
#[cfg(windows)]
pub fn fallback(app: &AppHandle, id: u32, delta: i32) -> Result<Option<String>, String> {
    with_browser_store(app, |s| {
        s.journeys.get_mut(&id).and_then(|h| h.target(delta))
    })
}

#[cfg(windows)]
pub fn attach(
    app: &AppHandle,
    id: u32,
    core: &webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2,
) -> windows::core::Result<()> {
    use tauri::Manager;
    use webview2_com::{
        CallDevToolsProtocolMethodCompletedHandler, HistoryChangedEventHandler,
        Microsoft::Web::WebView2::Win32::*, WebResourceRequestedEventHandler, take_pwstr,
    };
    use windows::core::{PWSTR, w};
    let owner = app.clone();
    let _ = with_browser_store(app, |s| {
        if let Some(h) = s.journeys.get_mut(&id) {
            h.native.clear();
            h.adjacent = [None, None];
            h.verified = false;
        }
    });
    unsafe {
        let mut token = 0;
        core.AddWebResourceRequestedFilter(w!("*"), COREWEBVIEW2_WEB_RESOURCE_CONTEXT_DOCUMENT)?;
        core.add_WebResourceRequested(
            &WebResourceRequestedEventHandler::create(Box::new(move |_, args| {
                let Some(args) = args else { return Ok(()) };
                let mut context = COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL;
                args.ResourceContext(&mut context)?;
                if context != COREWEBVIEW2_WEB_RESOURCE_CONTEXT_DOCUMENT {
                    return Ok(());
                }
                let mut method = PWSTR::null();
                args.Request()?.Method(&mut method)?;
                let get = take_pwstr(method) == "GET";
                let _ = with_browser_store(&owner, |s| {
                    let h = s.journeys.entry(id).or_default();
                    if get {
                        h.verified = true;
                    } else {
                        *h = Journey {
                            blocked: true,
                            ..Default::default()
                        };
                    }
                });
                Ok(())
            })),
            &mut token,
        )?;
        let owner = app.clone();
        core.add_HistoryChanged(
            &HistoryChangedEventHandler::create(Box::new(move |sender, _| {
                let Some(sender) = sender else { return Ok(()) };
                let app = owner.clone();
                sender.CallDevToolsProtocolMethod(
                    w!("Page.getNavigationHistory"),
                    w!("{}"),
                    &CallDevToolsProtocolMethodCompletedHandler::create(Box::new(
                        move |result, data| {
                            result?;
                            let Ok(data) = serde_json::from_str::<serde_json::Value>(&data) else {
                                return Ok(());
                            };
                            let Some(index) = data["currentIndex"].as_u64().map(|v| v as usize)
                            else {
                                return Ok(());
                            };
                            let entries = &data["entries"];
                            let (Some(key), Some(url)) = (
                                entries[index]["id"].as_i64(),
                                entries[index]["url"].as_str(),
                            ) else {
                                return Ok(());
                            };
                            if url == "about:blank" {
                                return Ok(());
                            }
                            let Some(view) = app.get_webview(&format!("tab-{id}")) else {
                                return Ok(());
                            };
                            // History changes also cover in-document routing without a page load.
                            let hidden = &crate::engine::runtime_profile::scope(&app).hidden;
                            let page = Url::parse(url).ok();
                            if let Some(script) =
                                page.as_ref().and_then(|u| hidden.navigation(id, u, false))
                            {
                                let _ = view.eval(script);
                            }
                            let adjacent = [
                                index.checked_sub(1).and_then(|i| entries[i]["id"].as_i64()),
                                entries[index + 1]["id"].as_i64(),
                            ];
                            let _ = with_browser_store(&app, |s| {
                                let Some(tab) = s.tabs.iter_mut().find(|t| t.id == id) else {
                                    return;
                                };
                                let h = s.journeys.entry(id).or_default();
                                if !h.verified {
                                    return;
                                }
                                h.record(key, url.into(), adjacent);
                                if h.pending.is_none()
                                    && page.as_ref().is_some_and(|u| safe_page(u, url))
                                {
                                    tab.url = url.into();
                                }
                            });
                            super::emit_snapshot(&app);
                            Ok(())
                        },
                    )),
                )
            })),
            &mut token,
        )?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn restore_middle_then_branch() {
        let mut h = Journey::default();
        for i in 1..=3 {
            h.record(i, format!("https://a.test/{i}"), [Some(i - 1), None]);
        }
        assert_eq!(h.target(-1), None);
        h.record(2, "https://a.test/2".into(), [Some(1), Some(3)]);
        let mut restored: Journey =
            serde_json::from_str(&serde_json::to_string(&h).unwrap()).unwrap();
        restored.record(12, "https://a.test/2".into(), [None, None]);
        assert_eq!(restored.flags(), Some([true, true]));
        assert_eq!(restored.target(-1).as_deref(), Some("https://a.test/1"));
        restored.record(12, "https://a.test/2".into(), [None, None]);
        assert_eq!(restored.pending, Some(0));
        restored.record(13, "https://a.test/1".into(), [Some(12), None]);
        restored.record(14, "https://a.test/4".into(), [Some(13), None]);
        assert_eq!(restored.flags(), Some([true, false]));
        assert_eq!(restored.urls.len(), 2);
    }
    #[test]
    fn reject_sensitive_and_internal_entries() {
        for url in [
            "file:///a",
            "https://a.test/?token=a",
            "https://user:pass@a.test",
            "micro://settings",
        ] {
            assert!(!safe(url));
        }
    }
}
