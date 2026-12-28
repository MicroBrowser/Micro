<div align="center">
  <img src="public/micro-logo.png" alt="" width="112" />
  <h1>Micro</h1>
  <p>
    <a href="https://github.com/MicroBrowser/Micro/releases"><img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fmicrobrowser.app%2Fapi%2Fdownloads&amp;query=%24.message&amp;label=downloads&amp;labelColor=0b1f36&amp;color=2878be" alt="Windows installer downloads" /></a>
    <a href="https://github.com/MicroBrowser/Micro/releases/latest"><img src="https://img.shields.io/github/v/release/MicroBrowser/Micro?label=release&amp;labelColor=0b1f36&amp;color=2878be" alt="Latest release" /></a>
    <a href="#download"><img src="https://img.shields.io/badge/platform-Windows%20x64-blue?style=flat&amp;labelColor=0b1f36&amp;color=2878be" alt="Windows x64" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MPL%202.0-blue?style=flat&amp;labelColor=0b1f36&amp;color=2878be" alt="MPL 2.0" /></a>
  </p>
  <p>
    <a href="#download">Download</a> ·
    <a href="#benchmarks">Benchmarks</a> ·
    <a href="https://github.com/MicroBrowser/Micro/releases">Release notes</a> ·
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

<p align="center"><strong>A whole Windows browser in one 11.38 MB file.</strong></p>

Micro is an open-source browser for Windows built with Rust, Tauri and React. It is not a fork of Chromium or Firefox. It displays pages through [Microsoft Edge WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/). Micro's Rust code blocks requests to known ad and tracker domains by default.

[![MicroBrowser demo with a floating note and focus timer over a customized trail guide](.github/readme/focus-story.webp)](.github/readme/focus-story.webp)

## Inside Micro

Create a **Space** for a trip and group your booking tabs by city. Open a map beside your itinerary in **Split View**. You can pin the train timetable and switch back to your work Space without closing anything.

## Built in

<table>
  <tr>
    <td width="50%"><a href=".github/readme/tasks.webp"><img src=".github/readme/tasks.webp" alt="Tasks" /></a></td>
    <td width="50%"><a href=".github/readme/time.webp"><img src=".github/readme/time.webp" alt="Time" /></a></td>
  </tr>
  <tr>
    <td valign="top"><strong>Tasks</strong><br />Set a due date for booking the train. Check it off when the tickets arrive.</td>
    <td valign="top"><strong>Time</strong><br />See which sites took up your day. Start a focus timer for the next stretch.</td>
  </tr>
  <tr>
    <td width="50%"><a href=".github/readme/notes.webp"><img src=".github/readme/notes.webp" alt="Notes" /></a></td>
    <td width="50%"><a href=".github/readme/pets.webp"><img src=".github/readme/pets.webp" alt="Companion" /></a></td>
  </tr>
  <tr>
    <td valign="top"><strong>Notes</strong><br />Keep train times and packing lists in local Markdown notes beside the page.</td>
    <td valign="top"><strong>Companion</strong><br />Choose a companion in Settings. It walks across the screen and celebrates finished downloads. Its animations work offline.</td>
  </tr>
</table>

## Benchmarks

In our Windows test, Micro was **1.7× lighter on RAM than Chrome** and **26.7× lighter on disk than Zen**. Micro took the longest to open its first window. [Faster startup is on the roadmap](ROADMAP.md).

| Browser | First window | Idle RAM | Processes | App size | Micro was lighter by |
| :--- | ---: | ---: | ---: | ---: | ---: |
| <img src="public/micro-icon.png" width="16" height="16" alt="" />&nbsp;Micro | 733 ms | 121.7 MB | 7 | 17.11 MB | **Baseline** |
| <img src="public/browsers/chrome.png" width="16" height="16" alt="" />&nbsp;Chrome | 403 ms | 202.91 MB | 11 | 476.17 MB | **1.7× RAM** |
| <img src="public/browsers/edge.png" width="16" height="16" alt="" />&nbsp;Edge | 348 ms | 146.48 MB | 8 | 1012.32 MB | **59.2× disk** |
| <img src="public/browsers/firefox.png" width="16" height="16" alt="" />&nbsp;Firefox | 634 ms | 743.54 MB | 11 | 379.24 MB | **6.1× RAM** |
| <img src="public/browsers/brave.png" width="16" height="16" alt="" />&nbsp;Brave | 595 ms | 150.33 MB | 7 | 576.17 MB | **33.7× disk** |
| <img src=".github/readme/helium.png" width="16" height="16" alt="" />&nbsp;Helium | 426 ms | 690.36 MB | 10 | 445.03 MB | **5.7× RAM** |
| <img src="public/browsers/zen.png" width="16" height="16" alt="" />&nbsp;Zen | 660 ms | 505.76 MB | 10 | 457.61 MB | **26.7× disk** |

**How we measured.** Micro v0.1.0 on Windows 11 Pro with 8 GB RAM, December 26, 2026. We took the median of three private launches after a warm-up. We measured private memory and processes 30 seconds after the first window appeared, including WebView2 processes. App size excludes profiles and shared runtimes. Ratios divide the other browser’s measurement by Micro’s.

[Compare all results and browser versions](https://microbrowser.app/#benchmarks)

## Switching browsers

Micro looks for local profiles from the following browsers.

<p>
  <img src="docs/browser-badges/brave.svg" alt="Brave" height="32" />
  <img src="docs/browser-badges/chrome.svg" alt="Chrome" height="32" />
  <img src="docs/browser-badges/chromium.svg" alt="Chromium" height="32" />
  <img src="docs/browser-badges/edge.svg" alt="Edge" height="32" />
  <img src="docs/browser-badges/firefox.svg" alt="Firefox" height="32" />
  <img src="docs/browser-badges/librewolf.svg" alt="LibreWolf" height="32" />
  <img src="docs/browser-badges/opera.svg" alt="Opera" height="32" />
  <img src="docs/browser-badges/opera-gx.svg" alt="Opera GX" height="32" />
  <img src="docs/browser-badges/vivaldi.svg" alt="Vivaldi" height="32" />&nbsp;<img src="docs/browser-badges/zen.svg" alt="Zen" height="32" />
</p>

During setup, choose a browser profile to copy bookmarks or recent history. Choose **Micro** to restore an encrypted `.micro` backup as new profiles, or import bookmarks (HTML) and history (CSV) into the current profile. You can also import later in **Settings > Backup & transfer**. Passwords and signed-in sessions stay in your old browser.

## Privacy by default

- **Local data.** No Micro account is required. Your history, bookmarks, notes and tasks stay on your PC. Websites and search engines receive the requests you send them.
- **Diagnostics.** Micro has no first-party browsing analytics. WebView2 sends [required diagnostics](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy) to Microsoft. Windows settings control optional diagnostics.
- **Reputation checks.** WebView2 enables [Microsoft Defender SmartScreen](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy#smartscreen) by default. It can send URLs and download information to Microsoft to check for threats.
- **Private windows.** Private tabs stay out of your regular history and restored sessions. Files you download stay on disk.

## Download

| Platform | Architecture | Installer | Requires |
| --- | --- | --- | --- |
| Windows | x64 | [`Micro-Windows-x64-setup.exe`](https://github.com/MicroBrowser/Micro/releases/latest/download/Micro-Windows-x64-setup.exe) | Windows 10 or 11 with WebView2 |

The [v0.2.0 Windows preview](CHANGELOG.md#020) adds custom space icons, resizable page captures and desktop pet chat. Setup may need internet access to install WebView2. If you already use Micro, open **Settings → About → Check for updates**.

The preview installer has no Windows publisher signature. If SmartScreen shows **Windows protected your PC**, verify the download against `SHA256SUMS` on the [official release page](https://github.com/MicroBrowser/Micro/releases/latest). Only if the hash matches and you trust the source, choose **More info**, then **Run anyway**. Follow the setup prompts and open Micro from the Start menu.

To check for signed updates, open **Settings > About** and select **Check for updates**. Enable **Update automatically** for daily checks starting at the next launch. Verified updates install when you close Micro.

[All releases](https://github.com/MicroBrowser/Micro/releases) · [Changelog](https://microbrowser.app/release-notes) · [Windows benchmarks](https://microbrowser.app/#benchmarks) · [Roadmap](ROADMAP.md)

## Run from source

Install Node.js 24, pnpm 12.29.0, stable Rust and the [Tauri prerequisites for Windows](https://tauri.app/start/prerequisites/), including Microsoft C++ Build Tools and WebView2.

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

Release build · `pnpm tauri build`

## Contributing

For a larger change, [open an issue](https://github.com/MicroBrowser/Micro/issues/new) first so we can discuss the problem and agree on the scope. Read the [contribution guide](CONTRIBUTING.md) before submitting a pull request.

[Report a bug](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) · [Request a feature](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml)

## Security

Follow the [private reporting instructions](SECURITY.md) for vulnerabilities. Keep sensitive details out of public issues.

## License

Micro's source code is licensed under the [Mozilla Public License 2.0](LICENSE). The optional cookie banner filter uses [rules adapted from EasyList Cookie](src-tauri/src/engine/blocker/cookie.txt) by the EasyList authors under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). The MPL does not grant trademark rights to the Micro name or logo.

## Acknowledgements

Micro uses [Tauri](https://tauri.app/) and [Wry](https://github.com/tauri-apps/wry) to host its [React](https://react.dev/) interface and [WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) pages. Thanks to the [EasyList authors](https://easylist.to/) for the cookie banner rules.

[flag-icons](public/flags/LICENSE.txt) · [Dashboard Icons](public/browsers/README.md) · [Gil Barbara Logos](public/pins/README.md)
