pub mod blocker;
mod constants;
pub mod downloads;
pub mod layout;
mod payloads;
pub mod peek;
pub mod profile;
pub mod recent;
pub mod sleep;
mod state;
mod tabs;
pub mod url;
mod webviews;

pub use state::{BrowserState, BrowserStore, Organization, SplitOrientation, organize, snapshot};
pub use tabs::{
    TabMenu, activate, close, create, navigate, open_url, restore, reverse_split,
    set_split_orientation, show_split_menu, split, unsplit,
};
pub use webviews::{
    PagePreferences, configure_pages, find, hide_all, history, reload, set_background,
    set_page_zoom, split_guide, stop, sync_visible,
};
