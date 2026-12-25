//! Native regression runner. Only built with --example lifecycle.
#[cfg(windows)]
#[allow(dead_code, unused_imports)]
#[path = "../src/engine/mod.rs"]
mod engine;
#[cfg(not(windows))]
fn main() {
    println!("Windows WebView2 required");
}
#[cfg(windows)]
fn main() {
    suite::run()
}

#[cfg(windows)]
mod suite {
    use super::engine;
    use serde_json::json;
    use std::{
        env, fs,
        io::Write,
        path::PathBuf,
        sync::mpsc,
        thread::sleep,
        time::{Duration, Instant},
    };
    use tauri::{AppHandle, Manager};
    use webview2_com::{
        ExecuteScriptCompletedHandler, Microsoft::Web::WebView2::Win32::ICoreWebView2_3,
    };
    use windows::core::{BOOL, Interface, w};

    fn dir() -> PathBuf {
        PathBuf::from(env::var_os("MICRO_LIFECYCLE_DIR").expect("Run benchmark/lifecycle.py"))
    }
    fn log(value: serde_json::Value) {
        let mut out = fs::OpenOptions::new()
            .append(true)
            .create(true)
            .open(dir().join("events"))
            .unwrap();
        writeln!(out, "{value}").unwrap();
    }
    fn sample(app: &AppHandle, stage: &str, start: Instant) {
        let ms = start.elapsed().as_millis();
        sleep(Duration::from_millis(400));
        let live = app
            .webviews()
            .keys()
            .filter(|s| s.starts_with("tab-"))
            .count();
        log(json!({"stage":stage,"ms":ms,"live":live}));
    }
    fn wait(label: &str, mut ready: impl FnMut() -> bool) -> Result<(), String> {
        let start = Instant::now();
        while !ready() {
            if start.elapsed() > Duration::from_secs(15) {
                return Err(format!("Timed out: {label}"));
            }
            sleep(Duration::from_millis(25));
        }
        Ok(())
    }
    fn page(app: &AppHandle, id: u32) -> Result<tauri::Webview, String> {
        app.get_webview(&format!("tab-{id}"))
            .ok_or_else(|| format!("Missing tab {id}"))
    }
    fn visible(app: &AppHandle, id: u32) -> Result<bool, String> {
        let (tx, rx) = mpsc::channel();
        page(app, id)?
            .with_webview(move |view| unsafe {
                let mut flag = BOOL::default();
                let _ = tx.send(
                    view.controller()
                        .IsVisible(&mut flag)
                        .map(|_| flag.as_bool())
                        .map_err(|e| e.to_string()),
                );
            })
            .map_err(|e| e.to_string())?;
        rx.recv_timeout(Duration::from_secs(3))
            .map_err(|e| e.to_string())?
    }
    fn muted(app: &AppHandle, id: u32) -> bool {
        use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2_8;
        let (tx, rx) = mpsc::channel();
        let _ = page(app, id).unwrap().with_webview(move |v| unsafe {
            let mut value = BOOL::default();
            if v.controller()
                .CoreWebView2()
                .and_then(|core| core.cast::<ICoreWebView2_8>())
                .and_then(|audio| audio.IsMuted(&mut value))
                .is_ok()
            {
                let _ = tx.send(value.as_bool());
            }
        });
        rx.recv_timeout(Duration::from_secs(2))
            .expect("WebView2 mute state")
    }

    fn suspended(app: &AppHandle, id: u32) -> Result<bool, String> {
        let (tx, rx) = mpsc::channel();
        page(app, id)?
            .with_webview(move |v| unsafe {
                let mut flag = BOOL::default();
                let result = v
                    .controller()
                    .CoreWebView2()
                    .and_then(|core| core.cast::<ICoreWebView2_3>())
                    .and_then(|p| p.IsSuspended(&mut flag));
                let _ = tx.send(result.map(|_| flag.as_bool()).map_err(|e| e.to_string()));
            })
            .map_err(|e| e.to_string())?;
        rx.recv_timeout(Duration::from_secs(3))
            .map_err(|e| e.to_string())?
    }
    fn probe(app: &AppHandle, id: u32) -> Option<serde_json::Value> {
        let (tx, rx) = mpsc::channel();
        page(app,id).ok()?.with_webview(move|v|unsafe{
 if let Ok(core)=v.controller().CoreWebView2(){
 let _=core.ExecuteScript(w!("document.readyState==='complete' && [location.pathname,performance.timeOrigin,history.length,window.scrollChecks,document.cookie,Object.getOwnPropertyNames(window).some(k=>k.startsWith('__micro_')||k==='__microBindings'||k==='__microPageSignal'),window.commandErrors]"),
 &ExecuteScriptCompletedHandler::create(Box::new(move|result,value|{result?;let _=tx.send(value);Ok(())})));
 }
 }).ok()?;
        serde_json::from_str(&rx.recv_timeout(Duration::from_secs(2)).ok()?).ok()
    }
    fn loaded(app: &AppHandle, id: u32, path: &str) -> Result<(), String> {
        wait(path, || probe(app, id).is_some_and(|v| v[0] == path))
    }
    // Send a trusted Shift-click to the fixture only, without moving the system pointer.
    fn verify_bridge(app: &AppHandle, id: u32) -> Result<(), String> {
        use tauri::Listener;
        use webview2_com::CallDevToolsProtocolMethodCompletedHandler;
        use windows::core::HSTRING;
        let (tx, rx) = mpsc::channel();
        let shell = app.get_webview("main").ok_or("Missing shell")?;
        let listener = shell.listen("shell-action", move |event| {
            if let Ok(("peek-request", url)) =
                serde_json::from_str::<(&str, String)>(event.payload())
            {
                let _ = tx.send(url);
            }
        });
        page(app, id)?
            .with_webview(move |v| unsafe {
                let Ok(core) = v.controller().CoreWebView2() else {
                    return;
                };
                for kind in ["mousePressed", "mouseReleased"] {
                    let params = json!({
                        "type": kind, "button": "left", "modifiers": 8,
                        "x": 15, "y": 15, "clickCount": 1
                    });
                    let _ = core.CallDevToolsProtocolMethod(
                        w!("Input.dispatchMouseEvent"),
                        &HSTRING::from(params.to_string()),
                        &CallDevToolsProtocolMethodCompletedHandler::create(Box::new(
                            |status, _| status,
                        )),
                    );
                }
            })
            .map_err(|e| e.to_string())?;
        let result = rx.recv_timeout(Duration::from_secs(3));
        shell.unlisten(listener);
        if !result.is_ok_and(|s| s.contains("/test-peek")) {
            return Err(format!("Missing Peek event on {id}"));
        }
        sleep(Duration::from_millis(80));
        let page = probe(app, id).ok_or("Missing bridge document")?;
        if page[5] != false || page[6] != 0 {
            return Err(format!("Visible page binding or command errors: {page}"));
        }
        Ok(())
    }

    fn exercise(app: &AppHandle, base: &str) -> Result<(), String> {
        let start = Instant::now();
        engine::configure_pages(
            app,
            [("Ctrl+T".to_string(), "newTab".to_string())]
                .into_iter()
                .collect(),
            100,
            Default::default(),
        )?;
        engine::restore(app)?;
        let phase = env::var("MICRO_PHASE").unwrap();
        if phase == "restart" {
            loaded(app, 1, "/second")?;
            for (delta, path) in [(-1, "/1"), (1, "/second"), (1, "/third"), (-1, "/second")] {
                wait("restored controls", || {
                    engine::snapshot(app).is_ok_and(|s| {
                        s.navigation
                            .get(&1)
                            .is_some_and(|flags| flags[usize::from(delta > 0)])
                    })
                })?;
                engine::history(app, 1, delta)?;
                loaded(app, 1, path)?;
            }
            sample(app, "restartHistory", start);
            let start = Instant::now();
            let addr = std::net::TcpListener::bind("127.0.0.1:0")
                .and_then(|s| s.local_addr())
                .map_err(|e| e.to_string())?;
            let refused = format!("http://{addr}/unreachable");
            engine::navigate(app, 1, refused.clone(), false)?;
            wait("Micro network error", || {
                engine::snapshot(app).is_ok_and(|s| s.failed.contains(&1))
            })?;
            if visible(app, 1)? {
                return Err("Native error page visible".into());
            }
            if !engine::snapshot(app)?
                .tabs
                .iter()
                .any(|t| t.id == 1 && t.url == refused)
            {
                return Err("Lost retry address".into());
            }
            engine::navigate(app, 1, format!("{base}/recovered"), false)?;
            loaded(app, 1, "/recovered")?;
            if !visible(app, 1)? || engine::snapshot(app)?.failed.contains(&1) {
                return Err("Retry still hidden".into());
            }
            if probe(app, 1).is_none_or(|v| v[3] != true) {
                return Err("Viewport or nested scroll boundaries failed".into());
            }
            sample(app, "connectionRefused", start);
            if tauri::async_runtime::block_on(engine::search::backdrop(page(app, 1)?)).is_ok() {
                return Err("Page could request a search backdrop".into());
            }
            engine::search::set_open(app, true)?;
            engine::search::set_open(app, false)?;
            if !visible(app, 1)? {
                return Err("Page stayed hidden after search".into());
            }
            // The opener is first in a restored strip of 50 tabs, far from the new tab.
            let lookup = engine::create(app)?.active_id;
            let back = engine::close(app, lookup)?;
            if back.active_id != 1 || !visible(app, 1)? {
                return Err("Closing the new tab did not return to its opener".into());
            }
            loaded(app, 1, "/recovered")?;
            page(app, 1)?
                .eval("document.cookie='ordinary=1;path=/'")
                .map_err(|e| e.to_string())?;
            wait("regular cookie", || {
                probe(app, 1).is_some_and(|v| v[4] == "ordinary=1")
            })?;
            let secret =
                engine::private_tab(app, Some(format!("{base}/private-test")), false)?.active_id;
            loaded(app, secret, "/private-test")?;
            if probe(app, secret).is_none_or(|v| v[4] != "") {
                return Err("Private cookie isolation".into());
            }
            page(app, secret)?
                .eval("document.cookie='secret=1;path=/'")
                .map_err(|e| e.to_string())?;
            wait("private cookie", || {
                probe(app, secret).is_some_and(|v| v[4] == "secret=1")
            })?;
            if std::fs::read_to_string(dir().join("session.json"))
                .map_err(|e| e.to_string())?
                .contains("private-test")
            {
                return Err("Private URL persisted".into());
            }
            engine::close(app, secret)?;
            loaded(app, 1, "/recovered")?;
            if probe(app, 1).is_none_or(|v| v[4] != "ordinary=1") {
                return Err("Normal profile contaminated".into());
            }
            let reopened =
                engine::private_tab(app, Some(format!("{base}/private-next")), false)?.active_id;
            loaded(app, reopened, "/private-next")?;
            if probe(app, reopened).is_none_or(|v| v[4] != "") {
                return Err("Private cookie survived final tab close".into());
            }
            engine::close(app, reopened)?;
            sample(app, "privateIsolation", start);
            page(app, 1)?
                .eval(
                    r#"(() => {
                    const ctx = new AudioContext(), tone = ctx.createOscillator();
                    const gain = ctx.createGain();
                    gain.gain.value = 0.002;
                    tone.connect(gain).connect(ctx.destination);
                    tone.start();
                    tone.stop(ctx.currentTime + 3);
                    tone.onended = () => ctx.close();
                })()"#,
                )
                .map_err(|e| e.to_string())?;
            let reading = |expected| {
                engine::snapshot(app).is_ok_and(|s| {
                    s.tabs
                        .iter()
                        .any(|t| t.id == 1 && t.audible && t.muted == expected)
                })
            };
            wait("playing page", || reading(false))?;
            engine::media::mute(app, vec![1], true)?;
            wait("native mute", || muted(app, 1) && reading(true))?;
            engine::media::mute(app, vec![1], false)?;
            wait("native unmute", || !muted(app, 1) && reading(false))?;
            sample(app, "nativeAudio", start);
            let before = probe(app, 1).ok_or("Missing source")?;
            page(app, 1)?
                .eval(
                    r#"const v=document.createElement('video'),c=document.createElement('canvas');
                document.body.append(v);v.controls=v.muted=true;v.srcObject=c.captureStream();
                setInterval(()=>c.getContext('2d').fillRect(0,0,20,20),80);v.play();"#,
                )
                .map_err(|e| e.to_string())?;
            wait("video playing", || {
                page(app,1).unwrap().eval("if(document.querySelector('video')?.readyState>=2)document.cookie='ready=1;path=/'").ok();
                probe(app, 1).is_some_and(|v| v[4].as_str().unwrap_or_default().contains("ready=1"))
            })?;
            let next = engine::create(app)?.active_id;
            engine::video::control(app, 1, "auto")?;
            if !visible(app, 1)? || engine::video::current(app) != Some(1) {
                return Err("Player hidden".into());
            }
            engine::video::control(app, 1, "pause")?;
            engine::video::control(app, 1, "return")?;
            if !visible(app, 1)?
                || probe(app, 1).is_none_or(|v| v[1] != before[1])
                || engine::snapshot(app)?.active_id != 1
            {
                return Err("Player lost its document".into());
            }
            engine::close(app, next)?;
            sample(app, "floatingVideo", start);
            return Ok(());
        }
        loaded(app, 1, "/1")?;
        if phase == "seed" {
            for path in ["/second", "/third"] {
                engine::navigate(app, 1, format!("{base}{path}"), false)?;
                loaded(app, 1, path)?;
            }
            engine::history(app, 1, -1)?;
            loaded(app, 1, "/second")?;
            sample(app, "savedMiddle", start);
            return Ok(());
        }
        log(json!({"stage":"engineReady"}));
        sample(app, "restore50", start);
        if app
            .webviews()
            .keys()
            .filter(|k| k.starts_with("tab-"))
            .count()
            != 1
        {
            return Err("Eager restore".into());
        }
        engine::navigate(app, 1, format!("{base}/second"), false)?;
        loaded(app, 1, "/second")?;
        engine::browsing_time::configure(app, true, 90)?;
        engine::browsing_time::foreground(app, true);
        sleep(Duration::from_millis(120));
        engine::browsing_time::foreground(app, false);
        let time_snapshot = || -> Result<serde_json::Value, String> {
            serde_json::to_value(engine::browsing_time::overview(app, None, 1)?)
                .map_err(|error| error.to_string())
        };
        let recorded = time_snapshot()?["days"][0]["sites"]["127.0.0.1"]
            .as_u64()
            .unwrap_or_default();
        sleep(Duration::from_millis(100));
        if recorded < 90 || time_snapshot()?["days"][0]["sites"]["127.0.0.1"] != recorded {
            return Err("Website time did not follow foreground attention".into());
        }
        let focus =
            |action| tauri::async_runtime::block_on(engine::focus::change(app.clone(), action));
        focus(engine::focus::Action::Start {
            short_break: None,
            long_break: None,
            detect_idle: false,
            minutes: 25,
            repeat: false,
            sites: vec!["127.0.0.1".into()],
        })?;
        wait("Focus hides an open site", || visible(app, 1) == Ok(false))?;
        if engine::navigate(app, 1, format!("{base}/distracting"), false).is_ok() {
            return Err("Focus allowed navigation from the address bar".into());
        }
        page(app, 1)?
            .navigate(
                format!("{base}/distracting")
                    .parse()
                    .map_err(|_| "Invalid fixture URL")?,
            )
            .map_err(|e| e.to_string())?;
        sleep(Duration::from_millis(250));
        if !probe(app, 1).is_some_and(|view| view[0] == "/second") {
            return Err("Focus allowed a native navigation".into());
        }
        focus(engine::focus::Action::Stop)?;
        if time_snapshot()?["todayFocusMs"]
            .as_u64()
            .unwrap_or_default()
            < 100
        {
            return Err("Focus elapsed time was not recorded".into());
        }
        engine::runtime_profile::scope(app).time.flush();
        wait("Focus restores the original page", || {
            visible(app, 1) == Ok(true)
        })?;
        sample(app, "focusSession", start);
        verify_bridge(app, 1)?;
        let before = probe(app, 1).ok_or("No second document")?;
        engine::activate(app, 2)?;
        loaded(app, 2, "/2")?;
        sample(app, "idle", Instant::now());
        sleep(Duration::from_secs(61));
        let start = Instant::now();
        let policy = serde_json::from_value(
            json!({"enabled":true,"minutes":1,"preference":"memory","exceptions":[]}),
        )
        .unwrap();
        engine::sleep::check(app, policy)?;
        wait("native suspend", || {
            engine::snapshot(app).is_ok_and(|s| s.sleeping.contains(&1))
                && suspended(app, 1) == Ok(true)
        })?;
        sample(app, "suspended", start);
        sleep(Duration::from_secs(3));
        let start = Instant::now();
        engine::activate(app, 1)?;
        wait("native resume", || suspended(app, 1) == Ok(false))?;
        if probe(app, 1) != Some(before) {
            return Err("Wake reloaded or changed the document".into());
        }
        sample(app, "wake", start);
        verify_bridge(app, 1)?;
        for (delta, path, flag) in [(-1, "/1", 0), (1, "/second", 1)] {
            let start = Instant::now();
            if !engine::snapshot(app)?
                .navigation
                .get(&1)
                .is_some_and(|flags| flags[flag])
            {
                return Err(format!("Control disabled for {path}"));
            }
            engine::history(app, 1, delta)?;
            loaded(app, 1, path)?;
            sample(app, if delta < 0 { "back" } else { "forward" }, start);
        }
        let start = Instant::now();
        for i in 0..20 {
            engine::activate(app, 2 - i % 2)?;
        }
        sample(app, "switch20", start);
        let start = Instant::now();
        engine::split(app, 1, 2)?;
        sample(app, "split", start);
        verify_bridge(app, 1)?;
        if engine::snapshot(app)?.active_id != 1 {
            return Err("Click did not focus first pane".into());
        }
        verify_bridge(app, 2)?;
        if engine::snapshot(app)?.active_id != 2 {
            return Err("Click did not focus second pane".into());
        }
        engine::search::set_open(app, true)?;
        engine::reverse_split(app)?;
        if visible(app, 1)? || visible(app, 2)? {
            return Err("Split covered search".into());
        }
        engine::search::set_open(app, false)?;
        if !visible(app, 1)? || !visible(app, 2)? {
            return Err("Missing split pane after search".into());
        }
        if env::var_os("MICRO_SCALE").is_none() {
            let before = engine::snapshot(app)?;
            if !before.sleeping.contains(&50) {
                return Err("Expected a deferred background tab".into());
            }
            let after = engine::close(app, 50)?;
            if after.sleeping.contains(&50)
                || after.active_id != before.active_id
                || after.split.is_none()
                || !visible(app, 1)?
                || !visible(app, 2)?
            {
                return Err(
                    "Closing a deferred tab disturbed the split or kept sleep state".into(),
                );
            }
        }
        engine::unsplit(app)?;
        if env::var_os("MICRO_SCALE").is_some() {
            for id in 3..=100 {
                let start = Instant::now();
                let path = format!("/{id}");
                if id <= 50 {
                    engine::activate(app, id)?;
                } else {
                    engine::open_url(app, format!("{base}{path}"), false, true)?;
                }
                loaded(app, id, &path)?;
                if id == 4 {
                    // Exercise the real pressure path without exhausting the host.
                    engine::sleep::residency::trim(app, engine::sleep::memory::Pressure::Critical)?;
                    wait("pressure discard", || page(app, 2).is_err())?;
                    if page(app, 1).is_err() || page(app, 3).is_err() {
                        return Err("Lost history or unsaved form".into());
                    }
                }
                if matches!(id, 10 | 50 | 100) {
                    sample(app, &format!("open{id}"), start);
                }
            }
            let count = app
                .webviews()
                .keys()
                .filter(|n| n.starts_with("tab-"))
                .count();
            if count > 64 || page(app, 3).is_err() || suspended(app, 1).is_err() {
                return Err("Residency or history protection failed".into());
            }
            let id = engine::snapshot(app)?
                .sleeping
                .into_iter()
                .find(|id| *id > 2 && app.get_webview(&format!("tab-{id}")).is_none())
                .ok_or("No discard")?;
            let start = Instant::now();
            engine::activate(app, id)?;
            loaded(app, id, &format!("/{id}"))?;
            sample(app, "reactivate", start);
        }
        let start = Instant::now();
        let mut state = engine::snapshot(app)?;
        state.tabs.sort_by_key(|t| t.id == state.active_id);
        for tab in state.tabs {
            engine::close(app, tab.id)?;
        }
        sleep(Duration::from_secs(2));
        sample(app, "closed", start);
        if app.webviews().keys().any(|k| k.starts_with("tab-")) {
            return Err("Leaked webviews".into());
        }
        Ok(())
    }
    pub fn run() {
        let base = format!(
            "http://127.0.0.1:{}",
            env::var("MICRO_TEST_PORT").unwrap().parse::<u16>().unwrap()
        );
        let root = dir();
        let mut context = tauri::generate_context!();
        let window = &mut context.config_mut().app.windows[0];
        window.url = tauri::WebviewUrl::External(format!("{base}/shell").parse().unwrap());
        window.additional_browser_args = Some(engine::WEBVIEW_ARGS.into());
        window.visible = false;
        tauri::Builder::default()
            .manage(engine::video::Player::default())
            .manage(engine::media::BackgroundPlayer::default())
            .manage(engine::sleep::Activity::default())
            .manage(engine::focus::Focus::default())
            .manage(engine::profile::Sites::default())
            .manage(engine::search::Search::default())
            .manage(engine::PagePreferences::default())
            .manage(engine::layout::SuggestionBounds::default())
            .manage(engine::layout::Insets::default())
            .manage(engine::runtime_profile::Runtime::new(
                engine::runtime_profile::Scope::open(
                    root.clone(),
                    engine::BrowserStore::open(root.join("session.json")).unwrap(),
                    None,
                )
                .unwrap(),
            ))
            .setup(move |app| {
                let handle = app.handle().clone();
                std::thread::spawn(move || {
                    let result = exercise(&handle, &base);
                    log(json!({"done":true,"error":result.err()}));
                    handle.exit(0);
                });
                Ok(())
            })
            .run(context)
            .unwrap();
    }
}
