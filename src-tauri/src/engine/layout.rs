use tauri::{LogicalPosition, LogicalSize, Manager, Window, window::Color};

use super::{
    constants::CHROME_HEIGHT,
    state::{PageLayout, SplitOrientation, page_layout},
};
use std::sync::Mutex;

// Chrome drawn above child WebView2 windows needs a cutout in each visible pane.
#[derive(Default)]
pub struct ToolBounds(Mutex<[Option<[u32; 4]>; 2]>);

pub(super) fn reset_for_profile_switch(app: &tauri::AppHandle) {
    // A replaced shell cannot run its React cleanup on the reused frame.
    #[cfg(windows)]
    if app.get_webview("main").is_none() {
        if let Some(window) = app.get_window("main") {
            let _ = frame_backdrop(&window, false);
        }
    }
    if let Ok(mut bounds) = app.state::<ToolBounds>().0.lock() {
        *bounds = Default::default();
    }
    if let Ok(mut bounds) = app.state::<SuggestionBounds>().0.lock() {
        *bounds = Default::default();
    }
    if let Ok(mut bounds) = app.state::<NoticeBounds>().0.lock() {
        *bounds = Default::default();
    }
    if let Ok(mut insets) = app.state::<Insets>().chrome.lock() {
        *insets = Default::default();
    }
}

pub fn set_tool_bounds(window: &Window, menu: bool, rect: Option<[u32; 4]>) -> Result<(), String> {
    let bounds = window.state::<ToolBounds>();
    let mut regions = bounds.0.lock().map_err(|e| e.to_string())?;
    let slot = &mut regions[usize::from(menu)];
    if *slot == rect {
        return Ok(());
    }
    *slot = rect;
    drop(regions);
    clip_pages(window, &page_layout(window.app_handle())?)
}

#[derive(Default)]
pub struct SuggestionBounds(Mutex<Option<[u32; 4]>>);

#[derive(Default)]
pub struct NoticeBounds(Mutex<Option<[u32; 4]>>);

pub fn set_notice_bounds(window: &Window, rect: Option<[u32; 4]>) -> Result<(), String> {
    set_overlay(window, &window.state::<NoticeBounds>().0, rect)
}

pub fn set_suggestion_bounds(window: &Window, rect: Option<[u32; 4]>) -> Result<(), String> {
    set_overlay(window, &window.state::<SuggestionBounds>().0, rect)
}

fn set_overlay(
    window: &Window,
    storage: &Mutex<Option<[u32; 4]>>,
    rect: Option<[u32; 4]>,
) -> Result<(), String> {
    let mut current = storage.lock().map_err(|e| e.to_string())?;
    if *current == rect {
        return Ok(());
    }
    *current = rect;
    drop(current);
    clip_pages(window, &page_layout(window.app_handle())?)
}

#[derive(Default)]
pub struct Insets {
    chrome: Mutex<ChromeInsets>,
    #[cfg(windows)]
    minimized: std::sync::atomic::AtomicBool,
    #[cfg(windows)]
    resize: Mutex<ResizeQueue>,
}

#[cfg(windows)]
#[derive(Default)]
struct ResizeQueue {
    last: Option<std::time::Instant>,
    pending: bool,
}

#[cfg(windows)]
impl ResizeQueue {
    // Apply isolated changes immediately. During a drag, consume the newest
    // client size in one trailing update, even if the drag has ended.
    fn request(&mut self, now: std::time::Instant) -> bool {
        let previous = self.last.replace(now);
        if self.pending {
            return false;
        }
        self.pending = previous
            .is_some_and(|then| now.duration_since(then) < std::time::Duration::from_millis(64));
        true
    }
}

#[cfg(windows)]
#[test]
fn rapid_resizes_share_a_single_pending_update() {
    use std::time::{Duration, Instant};
    let mut queue = ResizeQueue::default();
    let start = Instant::now();
    assert!(queue.request(start));
    assert!(!queue.pending);
    assert!(queue.request(start + Duration::from_millis(16)));
    assert!(queue.pending);
    assert!(!queue.request(start + Duration::from_millis(20)));
    assert!(!queue.request(start + Duration::from_millis(24)));
    queue.pending = false;
    assert!(queue.request(start + Duration::from_millis(300)));
    assert!(!queue.pending);
}

#[cfg(windows)]
fn size_shell(window: &Window) -> Result<(), String> {
    if let Some(shell) = window.get_webview("main") {
        let size = window.inner_size().map_err(|e| e.to_string())?;
        // Restoring the window often leaves the shell at the requested size.
        // Reusing the existing bounds avoids another controller resize.
        if size.width > 0 && size.height > 0 && shell.size().ok() != Some(size) {
            shell
                .set_bounds(tauri::Rect {
                    position: tauri::PhysicalPosition::new(0, 0).into(),
                    size: size.into(),
                })
                .map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

#[cfg(windows)]
fn resize_children(window: &Window) -> Result<(), String> {
    size_shell(window)?;
    apply_browser_bounds(window, &page_layout(window.app_handle())?)
}

#[cfg(windows)]
fn queue_resize(window: &Window) -> Result<(), String> {
    let insets = window.state::<Insets>();
    let mut queue = insets.resize.lock().map_err(|e| e.to_string())?;
    if !queue.request(std::time::Instant::now()) {
        return Ok(());
    }
    let pending = queue.pending;
    drop(queue);
    if !pending {
        return resize_children(window);
    }
    // Give WebView2 about two 60 Hz frames to finish the last surface change.
    // Only native layout waits. Page animation and input remain independent.
    let window = window.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_millis(32)).await;
        let app = window.app_handle().clone();
        let _ = app.run_on_main_thread(move || {
            if let Ok(mut queue) = window.state::<Insets>().resize.lock() {
                queue.pending = false;
            }
            if !minimized(window.app_handle()) {
                if let Err(error) = resize_children(&window) {
                    eprintln!("Resizing browser panes: {error}");
                }
            }
        });
    });
    Ok(())
}

#[cfg(windows)]
pub(super) fn minimized(app: &tauri::AppHandle) -> bool {
    app.state::<Insets>()
        .minimized
        .load(std::sync::atomic::Ordering::Relaxed)
}

pub fn resized(window: &Window) -> Result<(), String> {
    let app = window.app_handle();
    #[cfg(windows)]
    {
        let hidden = window.is_minimized().map_err(|e| e.to_string())?;
        let was_hidden = window
            .state::<Insets>()
            .minimized
            .swap(hidden, std::sync::atomic::Ordering::Relaxed);
        let managed_shell = app.try_state::<super::profiles::Profiles>().is_some();
        if hidden != was_hidden {
            if !hidden && managed_shell {
                size_shell(window)?;
            }
            // Child controllers never receive their parent's minimize message.
            // Keep the separate player and desktop pet windows independent.
            for label in ["main", "peek"] {
                if let Some(view) = app.get_webview(label) {
                    view.with_webview(move |native| unsafe {
                        if let Err(error) = native.controller().SetIsVisible(!hidden) {
                            eprintln!("Updating {label} visibility: {error}");
                        }
                    })
                    .map_err(|e| e.to_string())?;
                }
            }
            if hidden {
                return super::webviews::hide_all(app);
            }
            // Recompute the visible tabs since the session may have changed.
            return super::webviews::sync_visible(app);
        }
        if hidden {
            return Ok(());
        }
        if managed_shell {
            return queue_resize(window);
        }
    }
    apply_browser_bounds(window, &page_layout(app)?)
}

// Glass belongs to the outer HWND and the trusted shell only. Page controllers
// keep their opaque backgrounds, including during navigation and split view.
// DWM chooses the backdrop from the native frame, independently of shell CSS.
pub fn set_frame_dark(shell: tauri::Webview, dark: bool) -> Result<(), String> {
    if shell.label() != "main" {
        return Err("Only the main window can change the frame".into());
    }
    #[cfg(windows)]
    {
        use windows::Win32::{
            Foundation::HWND,
            Graphics::Dwm::{DWMWA_USE_IMMERSIVE_DARK_MODE, DwmSetWindowAttribute},
        };
        let window = shell.window();
        let hwnd = HWND(window.hwnd().map_err(|e| e.to_string())?.0);
        let value = i32::from(dark);
        unsafe {
            DwmSetWindowAttribute(
                hwnd,
                DWMWA_USE_IMMERSIVE_DARK_MODE,
                std::ptr::from_ref(&value).cast(),
                std::mem::size_of_val(&value) as u32,
            )
            .map_err(|e| e.to_string())?;
        }
    }
    #[cfg(not(windows))]
    let _ = dark;
    Ok(())
}

pub fn window_glass(shell: tauri::Webview, enabled: bool) -> Result<(), String> {
    if shell.label() != "main" {
        return Err("Only the main window supports glass".into());
    }
    #[cfg(windows)]
    {
        let window = shell.window();
        super::webviews::set_glass(shell.app_handle(), false);
        if !enabled {
            let reset = shell.set_background_color(None).map_err(|e| e.to_string());
            return frame_backdrop(&window, false).and(reset);
        }
        frame_backdrop(&window, true)?;
        // The host's white erase brush otherwise masks the backdrop even
        // when WebView2 reports a transparent default background.
        let clear = Some(Color(0, 0, 0, 0));
        if let Err(error) = window
            .set_background_color(clear)
            .and_then(|_| shell.set_background_color(clear))
        {
            let _ = frame_backdrop(&window, false);
            return Err(error.to_string());
        }
        super::webviews::set_glass(shell.app_handle(), true);
        Ok(())
    }
    #[cfg(not(windows))]
    if enabled {
        Err("Glass requires Windows".into())
    } else {
        Ok(())
    }
}

#[cfg(windows)]
pub fn hide_native_title(window: &Window) -> Result<(), String> {
    use windows::Win32::{
        Foundation::HWND,
        Graphics::Dwm::{
            DWMWA_BORDER_COLOR, DWMWA_COLOR_NONE, DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_ROUND,
            DwmSetWindowAttribute,
        },
        UI::Controls::{
            SetWindowThemeAttribute, WTA_NONCLIENT, WTA_OPTIONS, WTNCA_NODRAWCAPTION,
            WTNCA_NODRAWICON,
        },
    };
    // Keep the taskbar title and application icon, but suppress their native
    // frame painting even when glass is disabled or Windows redraws the frame.
    let hwnd = HWND(window.hwnd().map_err(|e| e.to_string())?.0);
    custom_frame::install(hwnd)?;
    // A shadowless frame loses automatic rounding. Let Windows 11 round it
    // when restored and handle maximized windows and resize targets itself.
    unsafe {
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_WINDOW_CORNER_PREFERENCE,
            std::ptr::from_ref(&DWMWCP_ROUND).cast(),
            std::mem::size_of_val(&DWMWCP_ROUND) as u32,
        );
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_BORDER_COLOR,
            std::ptr::from_ref(&DWMWA_COLOR_NONE).cast(),
            std::mem::size_of_val(&DWMWA_COLOR_NONE) as u32,
        );
    }
    let flags = WTNCA_NODRAWCAPTION | WTNCA_NODRAWICON;
    let options = WTA_OPTIONS {
        dwFlags: flags,
        dwMask: flags,
    };
    unsafe {
        SetWindowThemeAttribute(
            hwnd,
            WTA_NONCLIENT,
            std::ptr::from_ref(&options).cast(),
            std::mem::size_of_val(&options) as u32,
        )
        .map_err(|e| e.to_string())
    }
}

#[cfg(windows)]
mod custom_frame {
    use windows::Win32::{
        Foundation::{HWND, LPARAM, LRESULT, WPARAM},
        UI::{
            Shell::{DefSubclassProc, RemoveWindowSubclass, SetWindowSubclass},
            WindowsAndMessaging::{
                GWL_STYLE, GetWindowLongW, STYLESTRUCT, SWP_FRAMECHANGED, SWP_NOACTIVATE,
                SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER, SetWindowLongW, SetWindowPos, WM_NCACTIVATE,
                WM_NCDESTROY, WM_NCPAINT, WM_STYLECHANGING, WS_CAPTION,
            },
        },
    };

    // Micro owns the caption for the lifetime of the main window. Changes to
    // the backdrop must never restore the system title behind the WebView.
    unsafe extern "system" fn filter(
        hwnd: HWND,
        msg: u32,
        w: WPARAM,
        l: LPARAM,
        id: usize,
        _: usize,
    ) -> LRESULT {
        unsafe {
            if msg == WM_NCPAINT {
                return LRESULT(0);
            }
            if msg == WM_NCACTIVATE {
                // Tao still needs activation events. Passing -1 prevents
                // DefWindowProc from painting the caption on focus changes.
                return DefSubclassProc(hwnd, msg, w, LPARAM(-1));
            }
            if msg == WM_STYLECHANGING && w.0 as i32 == GWL_STYLE.0 {
                // Windows supplies a writable STYLESTRUCT for this message.
                (*(l.0 as *mut STYLESTRUCT)).styleNew &= !WS_CAPTION.0;
            } else if msg == WM_NCDESTROY {
                let _ = RemoveWindowSubclass(hwnd, Some(filter), id);
            }
            DefSubclassProc(hwnd, msg, w, l)
        }
    }

    pub(super) fn install(hwnd: HWND) -> Result<(), String> {
        unsafe {
            if !SetWindowSubclass(hwnd, Some(filter), 1, 0).as_bool() {
                return Err("Could not hide the native caption".into());
            }
            let style = GetWindowLongW(hwnd, GWL_STYLE) as u32;
            SetWindowLongW(hwnd, GWL_STYLE, (style & !WS_CAPTION.0) as i32);
            SetWindowPos(
                hwnd,
                None,
                0,
                0,
                0,
                0,
                SWP_FRAMECHANGED | SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE,
            )
            .map_err(|e| e.to_string())
        }
    }

    #[test]
    fn custom_frame_blocks_caption_paint_and_preserves_activation() {
        use windows::Win32::UI::WindowsAndMessaging::{
            CreateWindowExW, DestroyWindow, SendMessageW, WS_MAXIMIZEBOX, WS_OVERLAPPEDWINDOW,
        };
        unsafe extern "system" fn probe(
            hwnd: HWND,
            msg: u32,
            w: WPARAM,
            l: LPARAM,
            _: usize,
            _: usize,
        ) -> LRESULT {
            match msg {
                WM_NCPAINT => LRESULT(42),
                WM_NCACTIVATE => LRESULT(if l.0 == -1 { 10 + w.0 as isize } else { 1 }),
                _ => unsafe { DefSubclassProc(hwnd, msg, w, l) },
            }
        }
        unsafe {
            let hwnd = CreateWindowExW(
                Default::default(),
                windows::core::w!("STATIC"),
                None,
                WS_OVERLAPPEDWINDOW,
                0,
                0,
                400,
                300,
                None,
                None,
                None,
                None,
            )
            .unwrap();
            let original = GetWindowLongW(hwnd, GWL_STYLE) as u32;
            assert_eq!(original & WS_CAPTION.0, WS_CAPTION.0);
            assert!(SetWindowSubclass(hwnd, Some(probe), 2, 0).as_bool());
            install(hwnd).unwrap();
            assert_eq!(
                GetWindowLongW(hwnd, GWL_STYLE) as u32,
                original & !WS_CAPTION.0
            );
            let changed = original & !WS_MAXIMIZEBOX.0;
            SetWindowLongW(hwnd, GWL_STYLE, changed as i32);
            assert_eq!(
                GetWindowLongW(hwnd, GWL_STYLE) as u32,
                changed & !WS_CAPTION.0
            );
            assert_eq!(SendMessageW(hwnd, WM_NCPAINT, Some(WPARAM(1)), None).0, 0);
            for active in [0, 1] {
                assert_eq!(
                    SendMessageW(hwnd, WM_NCACTIVATE, Some(WPARAM(active)), None).0,
                    10 + active as isize
                );
            }
            let _ = RemoveWindowSubclass(hwnd, Some(probe), 2);
            DestroyWindow(hwnd).unwrap();
        }
    }
}

#[cfg(windows)]
fn frame_backdrop(window: &Window, enabled: bool) -> Result<(), String> {
    use windows::Win32::{
        Foundation::HWND,
        Graphics::Dwm::{
            DWM_SYSTEMBACKDROP_TYPE, DWMSBT_NONE, DWMSBT_TRANSIENTWINDOW,
            DWMWA_SYSTEMBACKDROP_TYPE, DwmExtendFrameIntoClientArea, DwmSetWindowAttribute,
        },
        UI::Controls::MARGINS,
    };
    let hwnd = HWND(window.hwnd().map_err(|e| e.to_string())?.0);
    let apply = |material: DWM_SYSTEMBACKDROP_TYPE| unsafe {
        DwmSetWindowAttribute(
            hwnd,
            DWMWA_SYSTEMBACKDROP_TYPE,
            std::ptr::from_ref(&material).cast(),
            std::mem::size_of_val(&material) as u32,
        )
    };
    // Request desktop Acrylic only on systems that support it. Negative
    // margins extend the compositor's surface through the entire client area.
    apply(if enabled {
        DWMSBT_TRANSIENTWINDOW
    } else {
        DWMSBT_NONE
    })
    .map_err(|e| e.to_string())?;
    let margins = MARGINS {
        cxLeftWidth: if enabled { -1 } else { 0 },
        ..Default::default()
    };
    if let Err(error) = unsafe { DwmExtendFrameIntoClientArea(hwnd, &margins) } {
        let _ = apply(DWMSBT_NONE);
        return Err(error.to_string());
    }
    if !enabled {
        window
            .set_background_color(None)
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[derive(Default, Clone, Copy, PartialEq)]
struct ChromeInsets {
    left: u32,
    top: u32,
    overlay: u32,
    controls: bool,
    panel: u32,
    sidebar_right: bool,
    panel_right: bool,
}

pub fn set_insets(
    window: &Window,
    left: u32,
    top: u32,
    overlay: u32,
    controls: bool,
    panel: u32,
    sidebar_right: bool,
    panel_right: bool,
) -> Result<(), String> {
    let inset = window.state::<Insets>();
    let resized = {
        let mut value = inset.chrome.lock().map_err(|e| e.to_string())?;
        let next = ChromeInsets {
            left: left.min(376),
            top: top.min(108),
            overlay: overlay.min(376),
            controls,
            panel: panel.min(480),
            panel_right,
            sidebar_right,
        };
        if *value == next {
            return Ok(());
        }
        let resized = ChromeInsets {
            overlay: next.overlay,
            ..*value
        } != next;
        *value = next;
        resized
    };
    #[cfg(windows)]
    if minimized(window.app_handle()) {
        return Ok(());
    }
    let state = page_layout(window.app_handle())?;
    if resized {
        apply_browser_bounds(window, &state)
    } else {
        clip_pages(window, &state)
    }
}

pub fn tab_label(id: u32) -> String {
    format!("tab-{id}")
}

pub fn content_bounds(window: &Window) -> Result<(f64, f64, f64, f64), String> {
    let scale = window.scale_factor().map_err(|e| e.to_string())?;
    let size = window.inner_size().map_err(|e| e.to_string())?;
    let width = size.width as f64 / scale;
    let ChromeInsets {
        left,
        top,
        panel,
        panel_right,
        sidebar_right,
        controls: caption,
        ..
    } = *window
        .state::<Insets>()
        .chrome
        .lock()
        .map_err(|e| e.to_string())?;
    let edge = if left > 0 { 8.0 } else { 0.0 };
    let rail = left as f64;
    let left =
        if sidebar_right { edge } else { rail } + if panel_right { 0.0 } else { panel as f64 };
    let top = if top == 0 { CHROME_HEIGHT } else { top as f64 };
    // Translate the entire split together without changing either viewport.
    let reserved = if caption && top >= 8.0 { 8.0 } else { top };
    let height = (size.height as f64 / scale - reserved - edge).max(1.0);
    Ok((
        left,
        top,
        (width - rail - panel as f64 - edge).max(1.0),
        height,
    ))
}

pub fn apply_bounds(window: &Window, id: u32) -> Result<(), String> {
    if super::video::current(window.app_handle()) == Some(id) {
        return Ok(());
    }
    let Some(webview) = window.app_handle().get_webview(&tab_label(id)) else {
        return Ok(());
    };
    let (x, y, width, height) = content_bounds(window)?;
    set_bounds(&webview, x, y, width, height)
}

// One native SetBounds call avoids presenting an intermediate position with
// the previous size during a resize or split change.
pub(super) fn set_bounds(
    view: &tauri::Webview,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
) -> Result<(), String> {
    let position = LogicalPosition::new(x, y);
    let size = LogicalSize::new(width, height);
    #[cfg(windows)]
    {
        let scale = view.window().scale_factor().map_err(|e| e.to_string())?;
        if view.bounds().is_ok_and(|current| {
            current.position.to_physical::<i32>(scale) == position.to_physical(scale)
                && current.size.to_physical::<u32>(scale) == size.to_physical(scale)
        }) {
            return Ok(());
        }
    }
    view.set_bounds(tauri::Rect {
        position: position.into(),
        size: size.into(),
    })
    .map_err(|e| e.to_string())
}

pub(super) fn apply_browser_bounds(window: &Window, state: &PageLayout) -> Result<(), String> {
    position_pages(window, state)?;
    clip_pages(window, state)
}

fn position_pages(window: &Window, state: &PageLayout) -> Result<(), String> {
    let Some(split) = state.split.as_ref() else {
        return apply_bounds(window, state.active_id);
    };
    let (x, y, width, height) = content_bounds(window)?;
    let ratio = split.ratio.clamp(0.2, 0.8);
    let gap = 6.0_f64.min(if matches!(split.orientation, SplitOrientation::Stacked) {
        height
    } else {
        width
    });
    let panes = match split.orientation {
        SplitOrientation::SideBySide => {
            let first_width = ((width - gap) * ratio).max(0.0);
            [
                (split.first_id, x, y, first_width, height),
                (
                    split.second_id,
                    x + first_width + gap,
                    y,
                    (width - gap - first_width).max(0.0),
                    height,
                ),
            ]
        }
        SplitOrientation::Stacked => {
            let first_height = ((height - gap) * ratio).max(0.0);
            [
                (split.first_id, x, y, width, first_height),
                (
                    split.second_id,
                    x,
                    y + first_height + gap,
                    width,
                    (height - gap - first_height).max(0.0),
                ),
            ]
        }
    };
    for (id, pane_x, pane_y, pane_width, pane_height) in panes {
        if super::video::current(window.app_handle()) == Some(id) {
            continue;
        }
        if let Some(webview) = window.app_handle().get_webview(&tab_label(id)) {
            set_bounds(&webview, pane_x, pane_y, pane_width, pane_height)?;
        }
    }
    Ok(())
}

// Transparent documents rely on the standard white canvas. Site colors and
// Chromium's optional darkening are applied separately from the shell theme.
pub const PAGE_CANVAS: Color = Color(255, 255, 255, 255);

#[cfg(not(windows))]
fn clip_pages(_: &Window, _: &PageLayout) -> Result<(), String> {
    Ok(())
}

#[cfg(windows)]
fn clip_pages(window: &Window, state: &PageLayout) -> Result<(), String> {
    let ChromeInsets {
        left,
        overlay,
        sidebar_right,
        controls: caption,
        ..
    } = *window
        .state::<Insets>()
        .chrome
        .lock()
        .map_err(|e| e.to_string())?;
    let scale = window.scale_factor().map_err(|e| e.to_string())?;
    let tools = window
        .try_state::<ToolBounds>()
        .and_then(|state| state.0.lock().ok().map(|v| *v))
        .unwrap_or_default();
    let notice = window
        .try_state::<NoticeBounds>()
        .and_then(|state| state.0.lock().ok().and_then(|v| *v));
    let dropdown = *window
        .state::<SuggestionBounds>()
        .0
        .lock()
        .map_err(|e| e.to_string())?;
    let ids = match &state.split {
        Some(split) => [Some(split.first_id), Some(split.second_id)],
        None => [Some(state.active_id), None],
    };
    for id in ids.into_iter().flatten() {
        if super::video::current(window.app_handle()) == Some(id) {
            continue;
        }
        if let Some(page) = window.get_webview(&tab_label(id)) {
            page.with_webview(move |view| {
                use windows::Win32::{
                    Foundation::{HWND, POINT, RECT},
                    Graphics::Gdi::{
                        CombineRgn, CreateRectRgn, CreateRoundRectRgn, DeleteObject, EqualRgn,
                        GetWindowRgn, GetWindowRgnBox, MapWindowPoints, RGN_DIFF, SetWindowRgn,
                    },
                    UI::WindowsAndMessaging::{GetClientRect, GetParent},
                };
                // The controller owns this page's child HWND. Keep every handle on
                // the UI thread and transfer only the final region to Windows.
                unsafe {
                    let mut host = HWND::default();
                    if view.controller().ParentWindow(&mut host).is_err() || host.is_invalid() {
                        return;
                    }
                    if left == 0
                        && tools.iter().all(Option::is_none)
                        && dropdown.is_none()
                        && notice.is_none()
                    {
                        if GetWindowRgnBox(host, &mut RECT::default()).0 != 0 {
                            SetWindowRgn(host, None, true);
                        }
                        return;
                    }
                    let Ok(parent) = GetParent(host) else { return };
                    let mut frame = RECT::default();
                    let mut bounds = RECT::default();
                    if GetClientRect(parent, &mut frame).is_err()
                        || GetClientRect(host, &mut bounds).is_err()
                    {
                        return;
                    }
                    let mut origin = [POINT::default()];
                    MapWindowPoints(Some(parent), Some(host), &mut origin);
                    let POINT { x, y } = origin[0];
                    let px = |v: u32| (v as f64 * scale).round() as i32;
                    // Keep the bottom frame exposed when the caption translates a pane.
                    let bottom = if caption {
                        bounds.bottom.min(frame.bottom + y - px(8))
                    } else {
                        bounds.bottom
                    };
                    let page =
                        CreateRoundRectRgn(0, 0, bounds.right + 1, bottom + 1, px(16), px(16));
                    if page.is_invalid() {
                        return;
                    }
                    let exclude = |l, t, r, b, radius| {
                        let mask =
                            CreateRoundRectRgn(x + l, y + t, x + r + 1, y + b + 1, radius, radius);
                        if !mask.is_invalid() {
                            CombineRgn(Some(page), Some(page), Some(mask), RGN_DIFF);
                            let _ = DeleteObject(mask.into());
                        }
                    };
                    for [l, t, r, b] in tools.into_iter().flatten() {
                        exclude(px(l), px(t), px(r), px(b), 0);
                    }
                    if let Some([l, t, r, b]) = dropdown {
                        exclude(px(l), px(t), px(r), px(b), px(20));
                    }
                    if let Some([l, t, r, b]) = notice {
                        exclude(px(l), px(t), px(r), px(b), px(24));
                    }
                    if overlay > 8 {
                        let (start, end) = if sidebar_right {
                            (frame.right - px(overlay), frame.right - px(8))
                        } else {
                            (px(8), px(overlay))
                        };
                        exclude(start, px(8), end, frame.bottom - px(8), px(16));
                    }
                    // Changing a region invalidates the child even if its shape is
                    // identical. Compare the actual region, including any cutouts.
                    let previous = CreateRectRgn(0, 0, 0, 0);
                    if !previous.is_invalid() {
                        let same = GetWindowRgn(host, previous).0 != 0
                            && EqualRgn(previous, page).as_bool();
                        let _ = DeleteObject(previous.into());
                        if same {
                            let _ = DeleteObject(page.into());
                            return;
                        }
                    }
                    if SetWindowRgn(host, Some(page), true) == 0 {
                        let _ = DeleteObject(page.into());
                    }
                }
            })
            .map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}
