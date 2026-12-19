mod constants;
pub mod layout;
mod payloads;
mod state;
mod tabs;
mod webviews;

pub use state::ActiveTab;
pub use tabs::close;
pub use webviews::{activate, hide_all, history, load_page, reload, set_background};
