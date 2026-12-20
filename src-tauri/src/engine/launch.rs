//! Parse before creating any native windows. Never reinterpret a URL as flags.
use tauri::Url;

#[derive(Debug, PartialEq)]
pub enum Launch {
    Browser,
    Private,
    Link(String),
    Benchmark(String),
    Help,
    Version,
}

const HELP: &str = "Usage: micro [OPTIONS] [--] [URL]
  URL                 Open an HTTP or HTTPS link in a compact window
  --private-window    Open a private Micro window
  --external URL      Same as supplying a URL
  --benchmark-url URL Run a local benchmark
  -h, --help          Show this help
  -V, --version       Show the version";

fn parse(args: &[&str]) -> Result<Launch, &'static str> {
    let (raw, benchmark) = match args {
        [] => return Ok(Launch::Browser),
        ["--private-window" | "--incognito"] => return Ok(Launch::Private),
        ["--help" | "-h"] => return Ok(Launch::Help),
        ["--version" | "-V"] => return Ok(Launch::Version),
        ["--external" | "--", url] => (*url, false),
        ["--benchmark-url", url] => (*url, true),
        [arg] if arg.starts_with("--external=") => (&arg["--external=".len()..], false),
        [arg] if arg.starts_with("--benchmark-url=") => (&arg["--benchmark-url=".len()..], true),
        [arg] if !arg.starts_with('-') => (*arg, false),
        _ => return Err("Unknown option, missing URL or extra argument"),
    };
    let url = Url::parse(raw).map_err(|_| "Invalid web address")?;
    if !super::peek::allowed(&url)
        || matches!(
            url.host_str().unwrap_or_default().trim_end_matches('.'),
            "tauri.localhost" | "ipc.localhost" | "asset.localhost"
        )
    {
        return Err("Expected an HTTP or HTTPS address without credentials");
    }
    if benchmark {
        if !matches!(url.host_str(), Some("127.0.0.1" | "localhost" | "[::1]")) {
            return Err("Benchmarks require a loopback address");
        }
        Ok(Launch::Benchmark(url.into()))
    } else {
        Ok(Launch::Link(url.into()))
    }
}

pub fn read() -> Launch {
    let args: Vec<_> = std::env::args_os().skip(1).collect();
    let result = args
        .iter()
        .map(|v| v.to_str().ok_or("Invalid text in arguments"))
        .collect::<Result<Vec<_>, _>>()
        .and_then(|args| parse(&args));
    if let Ok(
        launch @ (Launch::Link(_) | Launch::Benchmark(_) | Launch::Browser | Launch::Private),
    ) = result
    {
        return launch;
    }
    // Release builds use the Windows GUI subsystem. Reuse the calling terminal for CLI output.
    #[cfg(all(windows, not(debug_assertions)))]
    unsafe {
        #[link(name = "kernel32")]
        unsafe extern "system" {
            fn AttachConsole(process: u32) -> i32;
        }
        AttachConsole(u32::MAX);
    }
    match result {
        Ok(Launch::Help) => println!("{HELP}"),
        Ok(Launch::Version) => println!("Micro {}", env!("CARGO_PKG_VERSION")),
        Err(message) => {
            eprintln!("micro: {message}\n{HELP}");
            std::process::exit(2)
        }
        _ => unreachable!(),
    }
    std::process::exit(0)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn launch_modes() {
        assert_eq!(parse(&[]), Ok(Launch::Browser));
        assert_eq!(parse(&["--private-window"]), Ok(Launch::Private));
        assert_eq!(parse(&["-V"]), Ok(Launch::Version));
        assert_eq!(parse(&["--help"]), Ok(Launch::Help));
        let link = "https://example.com/a?q=--help";
        for args in [
            vec![link],
            vec!["--", link],
            vec!["--external", link],
            vec!["--external=https://example.com/a?q=--help"],
        ] {
            assert_eq!(parse(&args), Ok(Launch::Link(link.into())));
        }
        assert_eq!(
            parse(&["--benchmark-url=http://127.0.0.1/test"]),
            parse(&["--benchmark-url", "http://127.0.0.1/test"])
        );
    }
    #[test]
    fn reject_bad_launches() {
        for args in [
            vec!["--unknown"],
            vec!["--external"],
            vec!["--", "--help"],
            vec!["--external", "javascript:alert(1)"],
            vec!["https://tauri.localhost/"],
            vec!["https://user@example.com"],
            vec!["--benchmark-url", "https://example.com"],
            vec!["--external", "https://example.com", "--help"],
        ] {
            assert!(parse(&args).is_err());
        }
    }
}

pub fn private_window() -> Result<(), String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let mut command = std::process::Command::new(exe);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000);
    }
    command
        .arg("--private-window")
        .spawn()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

pub struct PrivateDirectory(pub std::path::PathBuf);

pub fn directory(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
    use tauri::Manager;
    if let Some(root) = app.try_state::<PrivateDirectory>() {
        return Ok(root.0.clone());
    }
    app.path().app_data_dir().map_err(|e| e.to_string())
}
