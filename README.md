<div align="center">
  <img src="public/micro-logo.png" alt="Micro logo" width="112" />
  <h1>Micro</h1>
  <p>A desktop browser for Windows, built with Rust, Tauri, React and WebView2.</p>
  <p>
    <a href="#run-from-source">Build</a> |
    <a href="CONTRIBUTING.md">Contributing</a> |
    <a href="#languages">Languages</a> |
    <a href="SECURITY.md">Security</a> |
    <a href="LICENSE">MPL-2.0</a>
  </p>
</div>

## Languages

Choose **Settings > General > Interface language** to switch languages, or select **Match system** to follow Windows. Websites keep using your system preferences.

<bdi>Deutsch</bdi> &middot; <bdi>English</bdi> &middot; <bdi>Español</bdi> &middot; <bdi>Français</bdi> &middot; <bdi>Italiano</bdi> &middot; <bdi>Nederlands</bdi> &middot; <bdi>Polski</bdi> &middot; <bdi>Português (Brasil)</bdi> &middot; <bdi>Türkçe</bdi> &middot; <bdi>Русский</bdi> &middot; <bdi>Українська</bdi> &middot; <bdi>العربية</bdi> &middot; <bdi>አማርኛ</bdi> &middot; <bdi>हिन्दी</bdi> &middot; <bdi>한국어</bdi> &middot; <bdi>中文（中国）</bdi> &middot; <bdi>中文（台灣）</bdi> &middot; <bdi>日本語</bdi>

## Run from source

Install Node.js 24, pnpm 12.29.0, stable Rust and the [Tauri prerequisites for Windows](https://tauri.app/start/prerequisites/), including Microsoft C++ Build Tools and WebView2.

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

Run `pnpm tauri build` to create a release build.

## Get involved

[Report a bug](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml), [request a feature](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml) or read the [contributing guide](CONTRIBUTING.md) to get started with a pull request.

For security concerns, follow the [private reporting instructions](SECURITY.md).

## License

Micro is licensed under the [Mozilla Public License 2.0](LICENSE).
