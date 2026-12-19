pub fn title_for(url: &str) -> String {
    let Ok(parsed) = tauri::Url::parse(url) else {
        return url.to_string();
    };

    let host = parsed.host_str().unwrap_or(url);
    host.strip_prefix("www.").unwrap_or(host).to_string()
}
