pub fn title_for(url: &str) -> String {
    let Ok(parsed) = tauri::Url::parse(url) else {
        return url.to_string();
    };

    let host = parsed.host_str().unwrap_or(url);
    host.strip_prefix("www.").unwrap_or(host).to_string()
}

#[cfg(test)]
mod tests {
    use super::title_for;

    #[test]
    fn uses_host_without_www_as_title() {
        assert_eq!(title_for("https://www.example.com/path"), "example.com");
    }

    #[test]
    fn keeps_host_without_www_prefix() {
        assert_eq!(title_for("https://example.com"), "example.com");
    }

    #[test]
    fn falls_back_to_input_for_invalid_url() {
        assert_eq!(title_for("not a url"), "not a url");
    }
}
