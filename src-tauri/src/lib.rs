mod engine;

#[cfg(all(windows, feature = "signed-updates", not(debug_assertions)))]
mod updates;
#[cfg(all(windows, feature = "signed-updates", not(debug_assertions)))]
use updates::browser_updates;

#[cfg(not(all(windows, feature = "signed-updates", not(debug_assertions))))]
#[tauri::command]
fn browser_updates() -> Option<()> {
    None
}

use std::io;

use tauri::{
    AppHandle, LogicalPosition, Manager, WebviewUrl, WindowEvent, webview::WebviewBuilder,
};

use engine::BrowserState;

#[tauri::command]
async fn peek(
    app: AppHandle,
    action: String,
    url: Option<String>,
    bounds: Option<[u32; 4]>,
) -> Result<Option<String>, String> {
    engine::peek::manage(&app, &action, url, bounds)
}

#[tauri::command]
fn blocked_count(app: AppHandle) -> u64 {
    engine::runtime_profile::scope(&app).blocker.count()
}

#[tauri::command]
fn blocker_settings(
    app: AppHandle,
    update: Option<engine::blocker::Policy>,
) -> Result<engine::blocker::Policy, String> {
    engine::runtime_profile::scope(&app)
        .blocker
        .settings(update)
}

#[tauri::command]
fn shared_playback(
    webview: tauri::Webview,
    app: AppHandle,
    stop: Option<u32>,
) -> Result<Option<engine::media::Playing>, String> {
    if webview.label() != "main" || engine::snapshot(&app)?.tabs.iter().any(|t| t.private) {
        return Ok(None);
    }
    if let Some(id) = stop {
        engine::media::stop_playing(&app, id)?
    }
    Ok(engine::media::playing(&app))
}

#[tauri::command]
fn check_inactive_tabs(
    webview: tauri::Webview,
    app: AppHandle,
    policy: engine::sleep::Policy,
    cleanup: Option<engine::sleep::Cleanup>,
) -> Result<Vec<u32>, String> {
    if webview.label() != "main" {
        return Err("Unavailable".into());
    }
    let ids = match cleanup {
        Some(options) => engine::sleep::cleanup(&app, &policy, options)?,
        None => vec![],
    };
    engine::sleep::check(&app, policy)?;
    Ok(ids)
}

#[tauri::command]
async fn migration_profiles(
    webview: tauri::Webview,
) -> Result<Vec<engine::migration::Profile>, String> {
    if webview.label() != "main" {
        return Err("Unavailable".into());
    }
    tauri::async_runtime::spawn_blocking(engine::migration::profiles)
        .await
        .map_err(|e| e.to_string())
}
#[tauri::command]
async fn import_profile(
    webview: tauri::Webview,
    app: AppHandle,
    id: String,
    bookmarks: bool,
    history: bool,
) -> Result<engine::migration::Imported, String> {
    if webview.label() != "main" {
        return Err("Unavailable".into());
    }
    let recent = engine::runtime_profile::scope(&app).recent.clone();
    tauri::async_runtime::spawn_blocking(move || {
        engine::migration::import(&recent, id, bookmarks, history)
    })
    .await
    .map_err(|e| e.to_string())?
}
#[tauri::command]
async fn transfer_data(
    webview: tauri::Webview,
    app: AppHandle,
    owner: String,
    action: engine::profiles::backup::Transfer,
) -> Result<serde_json::Value, String> {
    if webview.label() != "main" {
        return Err("Unavailable".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        engine::profiles::backup::transfer(&app, owner, action)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn export_data(
    webview: tauri::Webview,
    kind: String,
    content: String,
) -> Result<bool, String> {
    if webview.label() != "main" {
        return Err("Unavailable".into());
    }
    tauri::async_runtime::spawn_blocking(move || engine::migration::export(kind, content))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
fn downloads(
    app: AppHandle,
    action: String,
    index: Option<usize>,
    expected: Option<String>,
) -> Result<engine::downloads::Downloads, String> {
    engine::downloads::manage(&app, action, index, expected)
}

#[tauri::command]
fn popup_sites(
    app: AppHandle,
    webview: tauri::Webview,
    change: Option<engine::popups::Change>,
) -> Result<Vec<String>, String> {
    if webview.label() != "main" {
        return Err("Only the browser settings can manage popup permissions.".into());
    }
    engine::runtime_profile::scope(&app)
        .popups
        .configure(change)
}

#[tauri::command]
async fn site_data(
    app: AppHandle,
) -> Result<std::collections::BTreeMap<String, engine::profile::Site>, String> {
    tauri::async_runtime::spawn_blocking(move || engine::profile::list(&app))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn site_permissions(
    app: AppHandle,
    origin: String,
    change: Option<engine::profile::PermissionChange>,
) -> Result<std::collections::BTreeMap<String, String>, String> {
    tauri::async_runtime::spawn_blocking(move || engine::profile::permissions(&app, origin, change))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn clear_profile(app: AppHandle, options: engine::profile::Clear) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || engine::profile::clear(&app, options))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
fn set_startup(app: AppHandle, fresh: bool) -> Result<(), String> {
    engine::runtime_profile::scope(&app)
        .browser
        .set_startup(fresh)
}

#[tauri::command]
fn set_page_zoom(app: AppHandle, id: u32, zoom: u32) -> Result<(), String> {
    engine::set_page_zoom(&app, id, zoom)
}

#[tauri::command]
async fn video(webview: tauri::Webview, id: u32, action: String) -> Result<(), String> {
    if !matches!(webview.label(), "main" | "player") {
        return Err("Use the browser controls".into());
    }
    let app = webview.app_handle().clone();
    if webview.label() == "player" && action == "return" {
        use engine::ShellEmitter;
        // Keep the IPC caller alive until the command has been acknowledged.
        return app
            .emit_shell("return-video", ())
            .map_err(|e| e.to_string());
    }
    tauri::async_runtime::spawn_blocking(move || engine::video::control(&app, id, &action))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn page_icons(
    app: AppHandle,
    request: engine::media::IconRequest,
) -> Result<std::collections::BTreeMap<String, String>, String> {
    tauri::async_runtime::spawn_blocking(move || engine::media::icons(&app, request))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
fn mute_tabs(app: AppHandle, ids: Vec<u32>, muted: bool) -> Result<(), String> {
    engine::media::mute(&app, ids, muted)
}

#[tauri::command]
async fn is_default_browser() -> bool {
    #[cfg(windows)]
    {
        tauri::async_runtime::spawn_blocking(engine::external::is_default)
            .await
            .unwrap_or(false)
    }
    #[cfg(not(windows))]
    false
}

#[tauri::command]
fn application_bytes(webview: tauri::Webview) -> Result<u64, String> {
    if webview.label() != "main" {
        return Err("Unavailable".into());
    }
    std::env::current_exe()
        .and_then(std::fs::metadata)
        .map(|m| m.len())
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn login_start(webview: tauri::Webview, enabled: Option<bool>) -> Result<bool, String> {
    if webview.label() != "main" {
        return Err("Unavailable".into());
    }
    #[cfg(windows)]
    return engine::external::login_start(enabled);
    #[cfg(not(windows))]
    {
        let _ = enabled;
        Err("Windows only".into())
    }
}

#[tauri::command]
async fn default_browser(webview: tauri::Webview) -> Result<(), String> {
    if webview.label() != "main" {
        return Err("Use Micro settings".into());
    }
    #[cfg(windows)]
    {
        use tauri_plugin_opener::OpenerExt;
        tauri::async_runtime::spawn_blocking(engine::external::register)
            .await
            .map_err(|e| e.to_string())??;
        webview
            .app_handle()
            .opener()
            .open_url(
                if cfg!(feature = "dev-channel") {
                    "ms-settings:defaultapps?registeredAppUser=Micro%20Dev"
                } else {
                    "ms-settings:defaultapps?registeredAppUser=Micro"
                },
                None::<&str>,
            )
            .map_err(|e| e.to_string())
    }
    #[cfg(not(windows))]
    Err("Available on Windows".into())
}

#[tauri::command]
fn set_frame_dark(webview: tauri::Webview, dark: bool) -> Result<(), String> {
    engine::layout::set_frame_dark(webview, dark)
}

#[tauri::command]
fn window_glass(webview: tauri::Webview, enabled: bool) -> Result<(), String> {
    engine::layout::window_glass(webview, enabled)
}

#[tauri::command]
async fn site_style(
    webview: tauri::Webview,
    id: u32,
    site: String,
    private: bool,
    edit: engine::site_styles::Edit,
) -> Result<String, String> {
    engine::site_styles::edit(webview, id, site, private, edit).await
}

#[tauri::command]
async fn save_capture(
    webview: tauri::Webview,
    image: String,
    choose: bool,
) -> Result<String, String> {
    #[cfg(windows)]
    return engine::downloads::capture(webview, image, choose);
    #[cfg(not(windows))]
    Err("Page capture unavailable".into())
}

#[tauri::command]
async fn page_tool(webview: tauri::Webview, id: u32, action: String) -> Result<String, String> {
    engine::tools::run(webview, id, action).await
}

#[tauri::command]
fn configure_pages(
    app: AppHandle,
    bindings: std::collections::HashMap<String, String>,
    zoom: u32,
    options: engine::tools::Options,
) -> Result<(), String> {
    engine::notifications::configure(&app, options.block_notifications);
    engine::configure_pages(&app, bindings, zoom, options)
}

#[tauri::command]
fn forget_visits(app: AppHandle, urls: Vec<String>) -> Result<Vec<engine::recent::Visit>, String> {
    engine::runtime_profile::scope(&app).recent.forget(urls)
}

#[tauri::command]
fn recent_visits(app: AppHandle) -> Result<Vec<engine::recent::Visit>, String> {
    engine::runtime_profile::scope(&app).recent.list()
}

#[tauri::command]
fn tool_bounds(window: tauri::Window, menu: bool, rect: Option<[u32; 4]>) -> Result<(), String> {
    engine::layout::set_tool_bounds(&window, menu, rect)
}

#[tauri::command]
fn notice_bounds(window: tauri::Window, rect: Option<[u32; 4]>) -> Result<(), String> {
    engine::layout::set_notice_bounds(&window, rect)
}

#[tauri::command]
fn suggestion_bounds(window: tauri::Window, rect: Option<[u32; 4]>) -> Result<(), String> {
    engine::layout::set_suggestion_bounds(&window, rect)
}

#[tauri::command]
fn set_insets(
    window: tauri::Window,
    left: u32,
    top: u32,
    overlay: u32,
    controls: bool,
    panel: Option<u32>,
    sidebar_right: Option<bool>,
    panel_right: Option<bool>,
) -> Result<(), String> {
    engine::layout::set_insets(
        &window,
        left,
        top,
        overlay,
        controls,
        panel.unwrap_or_default(),
        sidebar_right.unwrap_or_default(),
        panel_right.unwrap_or_default(),
    )
}

#[tauri::command]
async fn organize_tabs(
    app: AppHandle,
    action: engine::Organization,
) -> Result<BrowserState, String> {
    engine::organize(&app, action)
}

#[tauri::command]
async fn notes(
    app: tauri::AppHandle,
    action: engine::notes::Action,
    expected_profile: Option<String>,
) -> Result<Vec<engine::notes::Note>, String> {
    if engine::snapshot(&app)?.tabs.iter().any(|tab| tab.private) {
        return Err("Notes are unavailable in private browsing.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let scope = engine::profiles::checked_scope(&app, expected_profile.as_deref())?;
        engine::notes::run(&app, &scope.notes, action)
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn note_catalog(
    app: AppHandle,
    webview: tauri::Webview,
    expected_profile: Option<String>,
    update: Option<engine::notes::Catalog>,
) -> Result<engine::notes::Catalog, String> {
    if webview.label() != "main" || engine::snapshot(&app)?.tabs.iter().any(|tab| tab.private) {
        return Err("Notes are unavailable here.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let scope = engine::profiles::checked_scope(&app, expected_profile.as_deref())?;
        engine::notes::catalog(&scope.notes, update).map_err(|e| e.to_string())
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn configure_browsing_time(
    app: AppHandle,
    track: bool,
    retention: i64,
) -> Result<(), String> {
    engine::browsing_time::configure(&app, track, retention)
}

#[tauri::command]
async fn browsing_time(
    app: AppHandle,
    end: Option<i64>,
    days: i64,
) -> Result<engine::browsing_time::Overview, String> {
    engine::browsing_time::overview(&app, end, days)
}

#[tauri::command]
fn focus_status(app: AppHandle) -> Result<Option<engine::focus::Snapshot>, String> {
    engine::focus::status(&app)
}

#[tauri::command]
async fn change_focus(app: AppHandle, action: engine::focus::Action) -> Result<(), String> {
    engine::focus::change(app, action).await
}

#[tauri::command]
fn get_browser_state(app: AppHandle) -> Result<BrowserState, String> {
    engine::snapshot(&app)
}

#[tauri::command]
fn private_window(
    app: AppHandle,
    webview: tauri::Webview,
    close: Option<bool>,
) -> Result<BrowserState, String> {
    if webview.label() != "main" {
        return Err("Use Micro's tab menu".into());
    }
    engine::switch_session(&app, close.unwrap_or(false))
}

#[tauri::command]
fn private_tab(app: AppHandle, url: Option<String>, dark: bool) -> Result<BrowserState, String> {
    engine::private_tab(&app, url, dark)
}

#[tauri::command]
fn create_tab(app: AppHandle) -> Result<BrowserState, String> {
    engine::create(&app)
}

#[tauri::command]
async fn accept_close(
    webview: tauri::Webview,
    whole_window: bool,
    scope: u32,
    ids: Vec<u32>,
) -> Result<(), String> {
    if webview.label() != "main" {
        return Err("Only Micro can confirm closing tabs.".into());
    }
    engine::accept_close(webview.app_handle(), whole_window, scope, ids)
}

#[tauri::command]
async fn close_tab(app: AppHandle, id: u32) -> Result<BrowserState, String> {
    engine::close(&app, id)
}

#[tauri::command]
async fn reopen_tab(app: AppHandle) -> Result<BrowserState, String> {
    engine::reopen(&app)
}

#[tauri::command]
async fn activate_tab(app: AppHandle, id: u32) -> Result<BrowserState, String> {
    engine::activate(&app, id)
}

#[tauri::command]
async fn split_tabs(app: AppHandle, first_id: u32, second_id: u32) -> Result<BrowserState, String> {
    engine::split(&app, first_id, second_id)
}

#[tauri::command]
async fn add_split(
    app: AppHandle,
    source: u32,
    target: engine::SplitTarget,
) -> Result<BrowserState, String> {
    engine::add_split(&app, source, target)
}

#[tauri::command]
async fn fill_split(
    app: AppHandle,
    blank_id: u32,
    partner_id: u32,
    id: u32,
) -> Result<BrowserState, String> {
    engine::fill_split(&app, blank_id, partner_id, id)
}

#[tauri::command]
fn unsplit_tabs(app: AppHandle) -> Result<BrowserState, String> {
    engine::unsplit(&app)
}

#[tauri::command]
fn reverse_split(app: AppHandle) -> Result<BrowserState, String> {
    engine::reverse_split(&app)
}

#[tauri::command]
fn resize_split(
    window: tauri::Window,
    target: engine::SplitView,
    commit: bool,
) -> Result<(), String> {
    engine::resize_split(&window, target, commit)
}

#[tauri::command]
fn set_split_orientation(
    app: AppHandle,
    orientation: engine::SplitOrientation,
) -> Result<BrowserState, String> {
    engine::set_split_orientation(&app, orientation)
}

#[tauri::command]
fn show_split_menu(
    app: AppHandle,
    x: f64,
    y: f64,
    selected_ids: Vec<u32>,
    target_id: u32,
    vertical: bool,
    bookmarked: bool,
) -> Result<(), String> {
    engine::show_split_menu(&app, x, y, selected_ids, target_id, vertical, bookmarked)
}

#[tauri::command]
async fn navigate(
    app: AppHandle,
    id: u32,
    url: String,
    dark: bool,
) -> Result<BrowserState, String> {
    engine::navigate(&app, id, url, dark)
}

#[tauri::command]
async fn open_url(
    app: AppHandle,
    url: String,
    dark: bool,
    new_tab: bool,
) -> Result<BrowserState, String> {
    engine::open_url(&app, url, dark, new_tab)
}

#[tauri::command]
fn split_guide(app: AppHandle, id: u32, edge: Option<String>) -> Result<(), String> {
    engine::split_guide(&app, id, edge.as_deref())
}

#[tauri::command]
async fn search_backdrop(
    webview: tauri::Webview,
) -> Result<std::collections::HashMap<u32, String>, String> {
    engine::search::backdrop(webview).await
}

#[tauri::command]
fn set_search_open(app: AppHandle, open: bool) -> Result<(), String> {
    engine::search::set_open(&app, open)
}

#[tauri::command]
fn reload_page(app: AppHandle, id: u32, hard: bool) -> Result<(), String> {
    engine::reload(&app, id, hard)
}

#[tauri::command]
fn stop_page(app: AppHandle, id: u32) -> Result<(), String> {
    engine::stop(&app, id)
}

#[tauri::command]
fn find_in_page(app: AppHandle, id: u32, query: String, backwards: bool) -> Result<(), String> {
    engine::find(&app, id, query, backwards)
}

#[tauri::command]
fn webview_history(app: AppHandle, id: u32, delta: i32) -> Result<(), String> {
    engine::history(&app, id, delta)
}

fn io_error(error: impl std::fmt::Display) -> io::Error {
    io::Error::other(error.to_string())
}

#[tauri::command]
async fn shell_profile(
    webview: tauri::Webview,
    app: AppHandle,
    id: Option<String>,
    data: Option<engine::profiles::ShellData>,
) -> Result<Option<engine::profiles::ShellProfile>, String> {
    if webview.label() != "main" {
        return Err("Only the browser can access shell settings.".into());
    }
    let write = match (id, data) {
        (Some(id), Some(data)) => Some((id, data)),
        (None, None) => None,
        _ => return Err("Missing profile or shell data.".into()),
    };
    tauri::async_runtime::spawn_blocking(move || engine::profiles::shell_data(&app, write))
        .await
        .map_err(|e| e.to_string())?
}

fn handle_profiles(invoke: tauri::ipc::Invoke) {
    let tauri::ipc::Invoke {
        message, resolver, ..
    } = invoke;
    let webview = message.webview_ref();
    if webview.label() != "main" {
        resolver.reject("Only the browser can manage profiles.");
        return;
    }
    #[derive(serde::Deserialize)]
    struct Request {
        action: engine::profiles::Action,
    }
    let request = match message.payload() {
        tauri::ipc::InvokeBody::Json(payload) => {
            <Request as serde::Deserialize>::deserialize(payload)
        }
        tauri::ipc::InvokeBody::Raw(_) => {
            resolver.reject("Expected a JSON profile request.");
            return;
        }
    };
    let action = match request {
        Ok(request) => request.action,
        Err(error) => {
            resolver.reject(error.to_string());
            return;
        }
    };
    let app = webview.app_handle().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let reply = resolver.clone();
        let app_for_reply = app.clone();
        let result = engine::profiles::manage(&app, action, move |roster, switching| {
            if !switching {
                reply.resolve(roster);
                return Ok(());
            }
            // Complete the outgoing shell's IPC response on its window thread
            // before the engine queues the close of that shell.
            let (sent, receive) = std::sync::mpsc::sync_channel(1);
            app_for_reply
                .run_on_main_thread(move || {
                    reply.resolve(roster);
                    let _ = sent.send(());
                })
                .map_err(|error| error.to_string())?;
            receive
                .recv_timeout(std::time::Duration::from_secs(5))
                .map_err(|error| error.to_string())
        });
        if let Err(error) = result {
            resolver.reject(error);
        }
    });
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    use engine::launch::Launch;
    let launch = engine::launch::read();
    let private = matches!(launch, Launch::Private);
    let context = tauri::generate_context!();
    #[cfg(windows)]
    let context = {
        let mut context = context;
        if private {
            let window = &mut context.config_mut().app.windows[0];
            window.title = "Micro · Private window".into();
            window.incognito = true;
        }
        context.config_mut().app.windows[0].additional_browser_args =
            Some(engine::WEBVIEW_ARGS.into());
        context
    };
    let initial_link = match &launch {
        Launch::Open(url) => Some(url.clone()),
        _ => None,
    };
    let benchmark_url = match launch {
        Launch::Link(url) => {
            #[cfg(windows)]
            engine::external::run(context, &url);
            #[cfg(not(windows))]
            eprintln!("Link windows require Windows: {url}");
            return;
        }
        Launch::Benchmark(url) => Some(url),
        _ => None,
    };
    let mut context = context;
    context.config_mut().app.windows[0].create = false;
    let mut root = private.then(|| {
        tempfile::Builder::new()
            .prefix("micro-private-")
            .tempdir()
            .expect("Create private session")
    });
    let private_dir = root
        .as_ref()
        .map(|dir| engine::launch::PrivateDirectory(dir.path().to_path_buf()));
    let builder = tauri::Builder::default();
    #[cfg(windows)]
    let builder = if !private && benchmark_url.is_none() {
        builder.plugin(tauri_plugin_single_instance::init(|app, args, _| {
            engine::launch::activate(app, args)
        }))
    } else {
        builder
    };
    let exit_code = builder
        .manage(engine::notifications::Policy::default())
        .manage(engine::layout::ToolBounds::default())
        .manage(engine::layout::NoticeBounds::default())
        .manage(engine::video::Player::default())
        .manage(engine::media::BackgroundPlayer::default())
        .manage(engine::sleep::Activity::default())
        .manage(engine::focus::Focus::default())
        .manage(engine::profile::Sites::default())
        .manage(engine::search::Search::default())
        .manage(engine::PagePreferences::default())
        .manage(engine::peek::LinkMenu::default())
        .manage(engine::TabMenu::default())
        .manage(engine::desktop_pet::PetMenu::default())
        .manage(engine::layout::SuggestionBounds::default())
        .manage(engine::layout::Insets::default())
        // Let WebView2 route target="_blank" links through Micro's popup policy.
        // The opener's global click listener otherwise cancels them in remote frames.
        .plugin(
            tauri_plugin_opener::Builder::new()
                .open_js_links_on_click(false)
                .build(),
        )
        .setup(move |app| {
            if let Some(dir) = private_dir {
                app.manage(dir);
            }
            let mut app_data_dir =
                match (&benchmark_url, std::env::var_os("MICRO_BENCHMARK_PROFILE")) {
                    (Some(_), Some(profile)) => std::path::PathBuf::from(profile),
                    _ => engine::launch::directory(app.handle()).map_err(io_error)?,
                };
            let mut resume = false;
            if !private && benchmark_url.is_none() {
                #[cfg(all(windows, feature = "signed-updates", not(debug_assertions)))]
                updates::init(app.handle(), &app_data_dir)?;
                let profiles = engine::profiles::Profiles::open(
                    app_data_dir.clone(),
                    app.path().app_local_data_dir()?,
                )
                .map_err(io_error)?;
                resume = profiles.resume.load(std::sync::atomic::Ordering::Acquire);
                app_data_dir = profiles.data.clone();
                app.manage(profiles);
            }
            let session_path = app_data_dir.join("browser-session.json");
            let browser_store = if resume {
                engine::BrowserStore::open_resuming(session_path, true)
            } else {
                engine::BrowserStore::open(session_path)
            }
            .map_err(io_error)?;
            if private {
                browser_store.make_private().map_err(io_error)?;
            }
            let storage = engine::profiles::active_web(app.handle()).map_err(io_error)?;
            let scope = engine::runtime_profile::Scope::open(
                app_data_dir,
                browser_store,
                Some(storage.clone()),
            )
            .map_err(io_error)?;
            app.manage(engine::runtime_profile::Runtime::new(scope));
            engine::browsing_time::schedule(app.handle().clone());
            if cfg!(windows) && !private && benchmark_url.is_none() {
                // Keep the native frame independent of its replaceable browser shell.
                let config = &app.config().app.windows[0];
                let frame = tauri::window::WindowBuilder::from_config(app, config)?;
                // The standalone Windows frame has a separate OLE drop target
                // from the WebView2 child. Honor the same policy on both.
                #[cfg(windows)]
                let frame = frame.drag_and_drop(config.drag_drop_enabled);
                let window = frame.build()?;
                engine::profiles::attach_shell(app.handle(), &window, storage).map_err(io_error)?;
            } else {
                let window =
                    tauri::WebviewWindowBuilder::from_config(app, &app.config().app.windows[0])?
                        .data_directory(storage.directory);
                let window = match storage.identifier {
                    Some(id) => window.profile_identifier(id),
                    None => window,
                };
                let window =
                    match engine::profiles::migration_script(app.handle()).map_err(io_error)? {
                        Some(script) => window.initialization_script(&script),
                        None => window,
                    };
                window.build()?;
            }
            #[cfg(windows)]
            {
                let main = app
                    .get_window("main")
                    .ok_or_else(|| io::Error::other("main window not found"))?;
                engine::layout::hide_native_title(&main).map_err(io_error)?;
            }
            if benchmark_url.is_none() {
                engine::restore(app.handle()).map_err(io_error)?;
                if let Some(url) = initial_link {
                    engine::open_url(app.handle(), url, false, true).map_err(io_error)?;
                }
            }
            if let Some(url) = benchmark_url {
                let url = url.parse::<tauri::Url>().map_err(io_error)?;
                let window = app
                    .get_window("main")
                    .ok_or_else(|| io::Error::other("main window not found"))?;
                let main = app
                    .get_webview("main")
                    .ok_or_else(|| io::Error::other("main webview not found"))?;
                let scale = window.scale_factor().map_err(io_error)?;
                let size = window.inner_size().map_err(io_error)?;
                let width = size.width as f64 / scale;
                let height = size.height as f64 / scale;

                // WebView2 requires matching environment arguments for a shared user data folder.
                let builder = WebviewBuilder::new("benchmark", WebviewUrl::External(url));
                #[cfg(windows)]
                let builder = builder
                    .scroll_bar_style(tauri::webview::ScrollBarStyle::FluentOverlay)
                    .additional_browser_args(engine::WEBVIEW_ARGS);
                window
                    .add_child(
                        builder,
                        LogicalPosition::new(0.0, 0.0),
                        tauri::LogicalSize::new(width, height),
                    )
                    .map_err(io_error)?;
                main.hide().map_err(io_error)?;
            }
            #[cfg(windows)]
            engine::sleep::memory::start(app.handle());
            Ok(())
        })
        .on_window_event(|window, event| {
            if engine::desktop_pet::LABELS.contains(&window.label()) {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    use tauri::Emitter;
                    api.prevent_close();
                    let _ = window.emit_to("main", "desktop-pet-dismiss", ());
                }
                return;
            }
            if window.label() == "player" {
                match event {
                    WindowEvent::Resized(_) => engine::video::resize(window),
                    WindowEvent::CloseRequested { api, .. } => {
                        api.prevent_close();
                        let app = window.app_handle().clone();
                        tauri::async_runtime::spawn_blocking(move || {
                            let _ = engine::video::control(&app, 0, "close");
                        });
                    }
                    _ => {}
                }
                return;
            }
            if window.label() != "main" {
                return;
            }
            if let WindowEvent::CloseRequested { api, .. } = event {
                if !engine::webviews::confirm_close(window.app_handle(), true) {
                    api.prevent_close();
                    return;
                }
            }
            if let WindowEvent::Focused(active) = event {
                engine::browsing_time::foreground(window.app_handle(), *active);
            }
            if matches!(event, WindowEvent::Destroyed) {
                #[cfg(windows)]
                {
                    engine::sleep::memory::stop(window.app_handle());
                    engine::profiles::release_environment();
                }
                for label in engine::desktop_pet::LABELS {
                    if let Some(pet) = window.get_window(label) {
                        let _ = pet.destroy();
                    }
                }
                if let Some(player) = window.get_window("player") {
                    let _ = player.destroy();
                }
            }
            if matches!(
                event,
                WindowEvent::Destroyed | WindowEvent::CloseRequested { .. }
            ) {
                if let Some(scope) = engine::runtime_profile::try_scope(window.app_handle()) {
                    scope.blocker.flush();
                    engine::focus::checkpoint(window.app_handle());
                    scope.time.flush();
                }
            }
            if matches!(event, WindowEvent::Resized(_)) {
                if let Err(error) = engine::layout::resized(window) {
                    eprintln!("Resizing browser panes: {error}");
                }
            }
        })
        .invoke_handler({
            let handle: fn(tauri::ipc::Invoke) -> bool = tauri::generate_handler![
                browser_updates,
                engine::desktop_pet::pet_menu,
                engine::desktop_pet::desktop_pet,
                engine::desktop_pet::desktop_pet_ready,
                engine::webviews::page_pet,
                engine::speech::pet_speech,
                engine::desktop_pet::desktop_pet_search,
                engine::desktop_pet::desktop_pet_panel,
                shell_profile,
                organize_tabs,
                get_browser_state,
                focus_status,
                notes,
                note_catalog,
                browsing_time,
                configure_browsing_time,
                change_focus,
                migration_profiles,
                import_profile,
                export_data,
                transfer_data,
                recent_visits,
                forget_visits,
                tool_bounds,
                notice_bounds,
                suggestion_bounds,
                set_insets,
                set_page_zoom,
                page_icons,
                mute_tabs,
                is_default_browser,
                login_start,
                application_bytes,
                default_browser,
                set_frame_dark,
                window_glass,
                save_capture,
                page_tool,
                site_style,
                engine::customizations::site_customizations,
                video,
                configure_pages,
                set_startup,
                blocked_count,
                peek,
                blocker_settings,
                shared_playback,
                check_inactive_tabs,
                downloads,
                popup_sites,
                site_data,
                site_permissions,
                clear_profile,
                create_tab,
                private_window,
                private_tab,
                close_tab,
                accept_close,
                reopen_tab,
                activate_tab,
                split_tabs,
                add_split,
                fill_split,
                unsplit_tabs,
                reverse_split,
                resize_split,
                set_split_orientation,
                show_split_menu,
                navigate,
                open_url,
                search_backdrop,
                set_search_open,
                split_guide,
                reload_page,
                stop_page,
                find_in_page,
                webview_history
            ];
            move |invoke| {
                if invoke.message.command() == "profiles" {
                    handle_profiles(invoke);
                    true
                } else {
                    handle(invoke)
                }
            }
        })
        .build(context)
        .expect("error while building Micro")
        .run_return(move |_app, event| {
            if matches!(event, tauri::RunEvent::Exit) {
                drop(root.take());
                #[cfg(all(windows, feature = "signed-updates", not(debug_assertions)))]
                updates::install_on_exit(_app);
            }
        });
    if exit_code == 73 {
        std::process::Command::new(std::env::current_exe().expect("Browser executable"))
            .spawn()
            .expect("Reopen Micro");
    }
}
