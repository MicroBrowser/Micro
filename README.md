<div align="center">
  <img src="public/micro-logo.png" alt="" width="112" />
  <h1>Micro</h1>
  <p>
    <a href="https://microbrowser.app">Website</a> ·
    <a href="https://microbrowser.app/docs">Docs</a> ·
    <a href="CONTRIBUTING.md">Contributing</a> ·
    <a href="SECURITY.md">Security</a> ·
    <a href="LICENSE">MPL-2.0</a>
  </p>
</div>

<details align="center">
  <summary>Read in another language</summary>
  <sub>
    <a href="docs/readme/README.de.md">Deutsch</a> ·
    <a href="README.md">English</a> ·
    <a href="docs/readme/README.es.md">Español</a> ·
    <a href="docs/readme/README.fr.md">Français</a> ·
    <a href="docs/readme/README.it.md">Italiano</a> ·
    <a href="docs/readme/README.nl.md">Nederlands</a> ·
    <a href="docs/readme/README.pl.md">Polski</a> ·
    <a href="docs/readme/README.pt-BR.md">Português (Brasil)</a> ·
    <a href="docs/readme/README.tr.md">Türkçe</a> ·
    <a href="docs/readme/README.ru.md">Русский</a> ·
    <a href="docs/readme/README.uk.md">Українська</a> ·
    <a href="docs/readme/README.ar.md">العربية</a> ·
    <a href="docs/readme/README.am.md">አማርኛ</a> ·
    <a href="docs/readme/README.hi.md">हिन्दी</a> ·
    <a href="docs/readme/README.ko.md">한국어</a> ·
    <a href="docs/readme/README.zh-CN.md">简体中文</a> ·
    <a href="docs/readme/README.zh-TW.md">繁體中文</a> ·
    <a href="docs/readme/README.ja.md">日本語</a>
  </sub>
</details>

Micro is an open-source browser for Windows built with Rust, Tauri and React. It is not a fork of Chromium or Firefox. It displays pages through [Microsoft Edge WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/), which uses Chromium. Micro's Rust code blocks requests to known ad and tracker domains by default.

Give each project a **Space**. For a trip, group your flight and hotel tabs, then open your notes beside a map in **Split View**. Your notes stay on your device.

## Privacy

Micro keeps your history, bookmarks and notes on your PC. It has no built-in usage analytics. WebView2 sends [required diagnostics](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy) to Microsoft. Windows controls optional diagnostics. Websites and search engines receive the requests you send them.

## Run from source

Install Node.js 24, pnpm 12.29.0, stable Rust and the [Tauri prerequisites for Windows](https://tauri.app/start/prerequisites/), including Microsoft C++ Build Tools and WebView2.

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

Release build · `pnpm tauri build`

[Report a bug](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) · [Request a feature](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml)
