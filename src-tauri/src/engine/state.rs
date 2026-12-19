use std::sync::Mutex;

use tauri::Manager;

#[derive(Default)]
pub struct ActiveTab(pub Mutex<Option<u32>>);

pub fn set_active(app: &tauri::AppHandle, id: Option<u32>) {
    if let Ok(mut guard) = app.state::<ActiveTab>().0.lock() {
        *guard = id;
    }
}
