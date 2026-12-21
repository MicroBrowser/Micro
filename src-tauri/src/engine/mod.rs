// WebView2 shares a browser process across the shell and child views. Custom
// arguments replace Wry 0.58's defaults, so retain its menu and autoplay options.
#[cfg(windows)]
pub(crate) const WEBVIEW_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection,ElasticOverscroll --autoplay-policy=no-user-gesture-required";

pub mod blocker;
pub mod browsing_time;
mod constants;
pub mod downloads;
#[cfg(windows)]
pub mod external;
pub mod focus;
pub mod launch;
pub mod layout;
pub mod media;
pub mod migration;
pub mod notes;
pub mod notifications;
mod payloads;
pub mod peek;
pub mod profile;
pub mod profiles;
pub mod recent;
pub mod runtime_profile;
pub mod search;
pub mod sleep;
mod state;
mod tabs;
pub mod tools;
pub mod url;
pub mod video;
mod webviews;

pub use state::{BrowserState, BrowserStore, Organization, SplitOrientation, organize, snapshot};
pub use tabs::{
    TabMenu, activate, close, create, navigate, open_url, private_tab, reopen, restore,
    reverse_split, set_split_orientation, show_split_menu, split, switch_session, unsplit,
};
pub use webviews::{
    PagePreferences, configure_pages, find, history, reload, set_background, set_page_zoom,
    split_guide, stop,
};
