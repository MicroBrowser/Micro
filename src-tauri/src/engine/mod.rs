// Pass Some("") on every Windows builder sharing a WebView2 directory.
// Omitting this lets Wry 0.58 disable SmartScreen and override autoplay.
// Leave both decisions to the runtime and the user's browser policies.
#[cfg(windows)]
pub(crate) const WEBVIEW_ARGS: &str = "";

pub mod blocker;
pub mod browsing_time;
mod constants;
pub mod desktop_pet;
pub mod downloads;
// Route shell actions over one subscription. Browser snapshots keep their
// own event so their ordering and payload stay independent of UI actions.
pub(crate) trait ShellEmitter: tauri::Emitter<tauri::Wry> {
    fn emit_shell<T: serde::Serialize + Clone>(&self, kind: &str, data: T) -> tauri::Result<()> {
        self.emit_to(
            tauri::EventTarget::webview("main"),
            "shell-action",
            (kind, data),
        )
    }
}
impl<T: tauri::Emitter<tauri::Wry>> ShellEmitter for T {}

pub mod customizations;
#[cfg(windows)]
pub mod external;
pub mod focus;
mod hidden;
pub mod launch;
pub mod layout;
pub mod media;
pub mod migration;
pub mod notes;
pub mod notifications;
mod payloads;
pub mod peek;
pub mod popups;
pub mod profile;
pub mod profiles;
pub mod recent;
pub mod runtime_profile;
pub mod search;
pub mod site_styles;
pub mod sleep;
pub mod speech;
mod state;
mod tabs;
pub mod tools;
pub mod url;
pub mod video;
pub(crate) mod webviews;

pub use state::{
    BrowserState, BrowserStore, Organization, SplitOrientation, SplitTarget, SplitView, organize,
    snapshot,
};
pub(crate) use tabs::accept_close;
pub use tabs::{
    TabMenu, activate, add_split, close, create, fill_split, navigate, open_url, private_tab,
    reopen, resize_split, restore, reverse_split, set_split_orientation, show_split_menu, split,
    switch_session, unsplit,
};
pub use webviews::{
    PagePreferences, configure_pages, find, history, reload, set_background, set_page_zoom,
    split_guide, stop,
};
