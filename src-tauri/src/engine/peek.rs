use super::ShellEmitter;
use super::constants::INTERNAL_HOST;
use tauri::{
    AppHandle, Emitter, Manager, Url, WebviewUrl,
    menu::{ContextMenu, MenuBuilder, MenuItemBuilder},
    webview::{NewWindowResponse, WebviewBuilder},
};

#[derive(Default)]
pub struct LinkMenu(std::sync::Mutex<Option<tauri::menu::Menu<tauri::Wry>>>);

pub(super) fn allowed(url: &Url) -> bool {
    matches!(url.scheme(), "https" | "http")
        && url
            .host_str()
            .is_some_and(|h| h.trim_end_matches('.') != INTERNAL_HOST)
        && url.username().is_empty()
        && url.password().is_none()
}

// Keep WebView2's own Inspect command, including its exact hit-test target.
// Reuse the extra commands for the lifetime of this page.
#[cfg(windows)]
pub(super) fn page_menu(
    core: &webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2,
    environment: webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Environment,
    app: &AppHandle,
    id: u32,
    private: bool,
) -> windows::core::Result<()> {
    use std::{cell::RefCell, rc::Rc};
    use webview2_com::{
        ContextMenuRequestedEventHandler, CustomItemSelectedEventHandler,
        Microsoft::Web::WebView2::Win32::*, take_pwstr,
    };
    use windows::core::{HSTRING, Interface};

    unsafe {
        let settings = core.Settings()?;
        settings.SetAreDefaultContextMenusEnabled(true)?;
        settings.SetAreDevToolsEnabled(true)?;
        let menus = core.cast::<ICoreWebView2_11>()?;
        let env = environment.cast::<ICoreWebView2Environment9>()?;
        let target = Rc::new(RefCell::new(None::<String>));
        let mut items = Vec::new();
        let mut token = 0;
        for (event, label) in [
            (
                if private { "private-link" } else { "link-tab" },
                "Open link in new tab",
            ),
            ("peek-request", "Open link in Peek view"),
        ] {
            if private && event == "peek-request" {
                continue;
            }
            let item = env.CreateContextMenuItem(
                &HSTRING::from(label),
                None,
                COREWEBVIEW2_CONTEXT_MENU_ITEM_KIND_COMMAND,
            )?;
            let link = target.clone();
            let owner = app.clone();
            let selected = CustomItemSelectedEventHandler::create(Box::new(move |_, _| {
                if super::state::active_id(&owner) == Some(id) {
                    if let Some(url) = link.borrow_mut().take() {
                        let _ = owner.emit_shell(event, url);
                    }
                }
                Ok(())
            }));
            item.add_CustomItemSelected(&selected, &mut token)?;
            items.push(item);
        }
        let requested = ContextMenuRequestedEventHandler::create(Box::new(move |_, args| {
            target.borrow_mut().take();
            let Some(args) = args else { return Ok(()) };
            let hit = args.ContextMenuTarget()?;
            let mut has_link = Default::default();
            hit.HasLinkUri(&mut has_link)?;
            if !has_link.as_bool() {
                return Ok(());
            }
            let mut href = Default::default();
            hit.LinkUri(&mut href)?;
            let href = take_pwstr(href);
            if Url::parse(&href).is_ok_and(|url| allowed(&url)) {
                *target.borrow_mut() = Some(href);
                let menu = args.MenuItems()?;
                for item in &items {
                    menu.InsertValueAtIndex(0, item)?;
                }
            }
            Ok(())
        }));
        menus.add_ContextMenuRequested(&requested, &mut token)
    }
}

pub fn link(app: &AppHandle, id: u32, action: &str) -> Result<(), String> {
    let (kind, href) = action.split_once(':').ok_or("Missing link")?;
    let url = Url::parse(href).map_err(|e| e.to_string())?;
    if !allowed(&url) || super::state::active_id(app) != Some(id) {
        return Ok(());
    }
    let private = super::state::private(app, id);
    if private && kind == "peek" {
        return app
            .emit_shell("private-link", url.as_str())
            .map_err(|e| e.to_string());
    }
    if kind == "peek" {
        return app
            .emit_shell("peek-request", url.as_str())
            .map_err(|e| e.to_string());
    }
    let mut builder = MenuBuilder::new(app);
    for (event, label) in [
        ("peek-request", "Open link in Peek view"),
        ("link-tab", "Open link in new tab"),
        ("link-copy", "Copy link address"),
    ] {
        if private && event == "peek-request" {
            continue;
        }
        let event = if private && event == "link-tab" {
            "private-link"
        } else {
            event
        };
        let owner = app.clone();
        let target = href.to_string();
        let item = MenuItemBuilder::with_id(event, label)
            .handler(move |_, _| {
                let _ = owner.emit_shell(event, &target);
            })
            .build(app)
            .map_err(|e| e.to_string())?;
        builder = builder.item(&item);
    }
    let menu = builder.build().map_err(|e| e.to_string())?;
    let window = app.get_window("main").ok_or("Missing window")?;
    menu.popup(window).map_err(|e| e.to_string())?;
    *app.state::<LinkMenu>()
        .0
        .lock()
        .map_err(|e| e.to_string())? = Some(menu);
    Ok(())
}

pub fn manage(
    app: &AppHandle,
    action: &str,
    url: Option<String>,
    bounds: Option<[u32; 4]>,
) -> Result<Option<String>, String> {
    if action == "close" {
        let mut current = None;
        if let Some(view) = app.get_webview("peek") {
            current = view.url().ok().filter(allowed).map(|url| url.to_string());
            view.close().map_err(|e| e.to_string())?;
        }
        super::webviews::sync_visible(app)?;
        return Ok(current);
    }
    let [x, y, w, h] = bounds.ok_or("Missing bounds")?;
    let position = tauri::LogicalPosition::new(x as f64, y as f64);
    let size = tauri::LogicalSize::new(w.max(1) as f64, h.max(1) as f64);
    if action == "resize" {
        if let Some(view) = app.get_webview("peek") {
            view.set_bounds(tauri::Rect {
                position: position.into(),
                size: size.into(),
            })
            .map_err(|e| e.to_string())?;
        }
        return Ok(None);
    }
    let target = Url::parse(&url.ok_or("Missing link")?).map_err(|e| e.to_string())?;
    if !allowed(&target) {
        return Err("Unsupported link".into());
    }
    if super::focus::blocked(app, &target) {
        return Err(super::focus::BLOCKED.into());
    }
    if let Some(view) = app.get_webview("peek") {
        view.navigate(target).map_err(|e| e.to_string())?;
        return Ok(None);
    }
    let window = app.get_window("main").ok_or("Missing window")?;
    let owner = app.clone();
    let storage = super::profiles::active_web(app)?;
    let builder=WebviewBuilder::new("peek",WebviewUrl::External("about:blank".parse().unwrap())).data_directory(storage.directory)
        .disable_drag_drop_handler()
 .initialization_script("if (window===top) addEventListener('keydown',e=>{if(e.isTrusted&&e.key==='Escape')location.href='https://micro.internal/close-peek'},true)")
 .on_navigation(move|url|{
 if url.as_str()=="https://micro.internal/close-peek"{let _=owner.emit_shell("peek-dismiss",());return false;}
 if super::focus::blocked(&owner, url) {let _=owner.emit("focus-blocked",());return false;}
 allowed(url)||url.as_str()=="about:blank"
 })
 .on_new_window(|_,_|NewWindowResponse::Deny)
 .on_page_load(|view,load|{if matches!(load.event(),tauri::webview::PageLoadEvent::Finished){
 super::runtime_profile::scope(view.app_handle()).blocker.clone().hide_banners(&view,load.url());
 let _=view.app_handle().emit_shell("peek-location",load.url().as_str());
 }});
    let builder = match storage.identifier {
        Some(id) => builder.profile_identifier(id),
        None => builder,
    }
    .initialization_script(include_str!("page_scroll.js"));
    #[cfg(windows)]
    let builder = builder
        .scroll_bar_style(tauri::webview::ScrollBarStyle::FluentOverlay)
        .additional_browser_args(super::WEBVIEW_ARGS);
    let view = window
        .add_child(builder, position, size)
        .map_err(|e| e.to_string())?;
    #[cfg(windows)]
    {
        let blocker = super::runtime_profile::scope(app).blocker.clone();
        view.with_webview(move |v| unsafe {
            if let Ok(core) = v.controller().CoreWebView2() {
                if let Ok(settings) = core.Settings() {
                    let _ = settings.SetAreDevToolsEnabled(true);
                }
                let _ = blocker.attach(&core, v.environment());
            }
        })
        .map_err(|e| e.to_string())?;
    }
    super::webviews::hide_all(app)?;
    view.navigate(target).map_err(|e| e.to_string())?;
    view.set_focus().map_err(|e| e.to_string())?;
    Ok(None)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_plain_web_links() {
        for raw in [
            "file:///secret",
            "javascript:alert(1)",
            "https://micro.internal/action",
            "https://u:p@example.org",
            "micro://settings",
        ] {
            assert!(!allowed(&Url::parse(raw).unwrap()));
        }
        assert!(allowed(&Url::parse("http://localhost:9876/a?q=1").unwrap()));
    }
}
