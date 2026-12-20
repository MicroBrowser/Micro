//! Native request filtering for known advertising and telemetry hosts.
//! Keep page navigation intact. Only candidate requests cross into Rust on Windows.
#[cfg(any(windows, test))]
mod daily;
use serde::{Deserialize, Serialize};
use std::{
    fs,
    path::PathBuf,
    sync::{Arc, RwLock},
};
use tauri::Url;

const ADS: &[&str] = &[
    "doubleclick.net",
    "googlesyndication.com",
    "googleadservices.com",
    "googletagservices.com",
    "adnxs.com",
    "adsrvr.org",
    "amazon-adsystem.com",
    "adsystem.com",
    "pubmatic.com",
    "openx.net",
    "rubiconproject.com",
    "casalemedia.com",
    "criteo.com",
    "criteo.net",
    "taboola.com",
    "outbrain.com",
    "adform.net",
    "smartadserver.com",
    "moatads.com",
    "adroll.com",
    "advertising.com",
    "adservice.google.com",
    "ads.twitter.com",
    "ads.linkedin.com",
    "ad.doubleclick.net",
    "ads.yahoo.com",
    "mediavine.com",
];
const TRACKERS: &[&str] = &[
    "google-analytics.com",
    "analytics.google.com",
    "googletagmanager.com",
    "hotjar.com",
    "hotjar.io",
    "clarity.ms",
    "mixpanel.com",
    "segment.io",
    "api.segment.io",
    "cdn.segment.com",
    "scorecardresearch.com",
    "pixel.quantserve.com",
    "bat.bing.com",
    "analytics.tiktok.com",
    "snap.licdn.com",
    "tracking.g2crowd.com",
    "static.ads-twitter.com",
    "analytics.twitter.com",
    "api.amplitude.com",
    "cdn.amplitude.com",
    "fullstory.com",
];

#[derive(Clone, Serialize, Deserialize)]
pub struct Policy {
    #[serde(default)]
    banners: bool,
    ads: bool,
    trackers: bool,
    exceptions: Vec<String>,
}

impl Default for Policy {
    fn default() -> Self {
        Self {
            ads: true,
            trackers: true,
            banners: false,
            exceptions: vec![],
        }
    }
}

fn matches(host: &str, domain: &str) -> bool {
    let host = host.trim_end_matches('.');
    host == domain
        || host
            .strip_suffix(domain)
            .is_some_and(|prefix| prefix.ends_with('.'))
}

impl Policy {
    fn blocks(&self, page: &str, target: &str) -> bool {
        if page == target || self.exceptions.iter().any(|host| matches(page, host)) {
            return false;
        }
        let hit = |domains: &[&str]| {
            domains
                .iter()
                .any(|d| matches(target, d) && !matches(page, d))
        };
        (self.ads && hit(ADS)) || (self.trackers && hit(TRACKERS))
    }
}

#[derive(Clone)]
pub struct Blocker {
    path: PathBuf,
    policy: Arc<RwLock<Policy>>,
    #[cfg(windows)]
    blocked: Arc<daily::Daily>,
}

impl Blocker {
    pub fn open(path: PathBuf) -> Self {
        let policy = fs::read(&path)
            .ok()
            .and_then(|s| serde_json::from_slice(&s).ok())
            .unwrap_or_default();
        Self {
            #[cfg(windows)]
            blocked: Arc::new(daily::Daily::open(
                path.with_file_name("blocked-today.json"),
            )),
            path,
            policy: Arc::new(RwLock::new(policy)),
        }
    }
    pub fn hide_banners(&self, page: &tauri::Webview, url: &Url) {
        let Some(host) = url.host_str() else {
            return;
        };
        if !self
            .policy
            .read()
            .is_ok_and(|p| p.banners && !p.exceptions.iter().any(|s| matches(host, s)))
        {
            return;
        }
        // Only literal class and ID selectors from the bundled, attributed list.
        static CSS: std::sync::OnceLock<String> = std::sync::OnceLock::new();
        let css = CSS.get_or_init(|| {
            let selectors = include_str!("blocker/cookie.txt")
                .lines()
                .filter_map(|line| line.strip_prefix("##"))
                .filter(|s| {
                    s.starts_with(['.', '#'])
                        && s[1..]
                            .bytes()
                            .all(|c| c.is_ascii_alphanumeric() || c == b'_' || c == b'-')
                })
                .collect::<Vec<_>>()
                .join(",");
            format!("{selectors}{{display:none!important}}")
        });
        let origin = serde_json::to_string(&url.origin().ascii_serialization()).unwrap();
        let _=page.eval(format!("(()=>{{if(location.origin!=={origin})return;const s=document.createElement('style');s.textContent='{css}';document.head?.append(s)}})()"));
    }

    pub fn count(&self) -> u64 {
        #[cfg(windows)]
        {
            self.blocked.count(daily::today())
        }
        #[cfg(not(windows))]
        {
            0
        }
    }

    pub fn flush(&self) {
        #[cfg(windows)]
        if let Err(error) = self.blocked.flush() {
            eprintln!("Could not save daily blocker count: {error}");
        }
    }
    pub fn settings(&self, update: Option<Policy>) -> Result<Policy, String> {
        let mut state = self.policy.write().map_err(|e| e.to_string())?;
        if let Some(mut next) = update {
            let mut hosts = Vec::new();
            for name in next.exceptions {
                let raw = if name.contains("://") {
                    name
                } else {
                    format!("https://{name}")
                };
                let url = Url::parse(&raw).map_err(|_| "Enter a website or domain")?;
                if !matches!(url.scheme(), "http" | "https")
                    || !url.username().is_empty()
                    || url.password().is_some()
                {
                    return Err("Enter a website without credentials".into());
                }
                let host = url
                    .host_str()
                    .ok_or("Missing host")?
                    .trim_end_matches('.')
                    .to_string();
                if host.is_empty() || host.contains('*') {
                    return Err("Enter an exact domain".into());
                }
                if !hosts.contains(&host) {
                    hosts.push(host);
                }
            }
            next.exceptions = hosts;
            fs::write(
                &self.path,
                serde_json::to_vec(&next).map_err(|e| e.to_string())?,
            )
            .map_err(|e| e.to_string())?;
            *state = next;
        }
        Ok(state.clone())
    }

    #[cfg(windows)]
    pub fn attach(
        &self,
        core: &webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2,
        environment: webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Environment,
    ) -> windows::core::Result<()> {
        use webview2_com::{
            Microsoft::Web::WebView2::Win32::*, WebResourceRequestedEventHandler, take_pwstr,
        };
        use windows::core::{HSTRING, Interface, PWSTR, w};
        let policy = self.policy.clone();
        let blocked = self.blocked.clone();
        unsafe {
            let modern = core.cast::<ICoreWebView2_22>().ok();
            for domain in ADS.iter().chain(TRACKERS) {
                // Wildcards preselect candidates. Validate the parsed hostname below.
                let pattern = HSTRING::from(format!("*://*{domain}*"));
                if let Some(api) = &modern {
                    api.AddWebResourceRequestedFilterWithRequestSourceKinds(
                        &pattern,
                        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL,
                        COREWEBVIEW2_WEB_RESOURCE_REQUEST_SOURCE_KINDS_ALL,
                    )?;
                } else {
                    core.AddWebResourceRequestedFilter(
                        &pattern,
                        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL,
                    )?;
                }
            }
            let handler = WebResourceRequestedEventHandler::create(Box::new(move |view, args| {
                let (Some(view), Some(args)) = (view, args) else {
                    return Ok(());
                };
                let mut context = COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL;
                args.ResourceContext(&mut context)?;
                if context == COREWEBVIEW2_WEB_RESOURCE_CONTEXT_DOCUMENT {
                    return Ok(());
                }
                let mut address = PWSTR::null();
                args.Request()?.Uri(&mut address)?;
                let Ok(request) = Url::parse(&take_pwstr(address)) else {
                    return Ok(());
                };
                let mut source = PWSTR::null();
                view.Source(&mut source)?;
                let Ok(page) = Url::parse(&take_pwstr(source)) else {
                    return Ok(());
                };
                let (Some(page), Some(target)) = (page.host_str(), request.host_str()) else {
                    return Ok(());
                };
                if policy.read().is_ok_and(|p| p.blocks(page, target)) {
                    let empty = environment.CreateWebResourceResponse(
                        None,
                        403,
                        w!("Blocked"),
                        w!("Cache-Control: no-store"),
                    )?;
                    args.SetResponse(&empty)?;
                    blocked.blocked();
                }
                Ok(())
            }));
            let mut token = 0;
            core.add_WebResourceRequested(&handler, &mut token)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn domain_rules_observe_label_boundaries() {
        let p = Policy::default();
        assert!(p.blocks("example.com", "ads.doubleclick.net"));
        assert!(!p.blocks("example.com", "notdoubleclick.net"));
        assert!(!p.blocks("example.com", "doubleclick.net.example.org"));
        assert!(!p.blocks("www.doubleclick.net", "ads.doubleclick.net"));
    }
    #[test]
    fn independent_categories_and_exceptions() {
        let mut p = Policy {
            ads: false,
            trackers: true,
            banners: false,
            exceptions: vec!["example.org".into()],
        };
        assert!(!p.blocks("news.org", "doubleclick.net"));
        assert!(p.blocks("notexample.org", "www.google-analytics.com"));
        assert!(!p.blocks("docs.example.org", "www.google-analytics.com"));
        p.trackers = false;
        assert!(!p.blocks("news.org", "www.google-analytics.com"));
    }
}
