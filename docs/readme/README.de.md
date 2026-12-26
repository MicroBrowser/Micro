<div align="center">
  <img src="../../public/micro-logo.png" alt="" width="112" />
  <h1>Micro</h1>
  <p>
    <a href="https://github.com/MicroBrowser/Micro/releases/latest/download/Micro-Windows-x64-setup.exe">Windows x64 (.exe)</a> ·
    <a href="https://microbrowser.app">Website</a> ·
    <a href="https://microbrowser.app/docs">Dokumentation</a> ·
    <a href="../../CONTRIBUTING.md">Mitwirken</a> ·
    <a href="../../SECURITY.md">Sicherheit</a> ·
    <a href="../../LICENSE">MPL-2.0</a>
  </p>
</div>

<details align="center">
  <summary>In einer anderen Sprache lesen</summary>
  <sub>
    <a href="README.de.md">Deutsch</a> ·
    <a href="../../README.md">English</a> ·
    <a href="README.es.md">Español</a> ·
    <a href="README.fr.md">Français</a> ·
    <a href="README.it.md">Italiano</a> ·
    <a href="README.nl.md">Nederlands</a> ·
    <a href="README.pl.md">Polski</a> ·
    <a href="README.pt-BR.md">Português (Brasil)</a> ·
    <a href="README.tr.md">Türkçe</a> ·
    <a href="README.ru.md">Русский</a> ·
    <a href="README.uk.md">Українська</a> ·
    <a href="README.ar.md">العربية</a> ·
    <a href="README.am.md">አማርኛ</a> ·
    <a href="README.hi.md">हिन्दी</a> ·
    <a href="README.ko.md">한국어</a> ·
    <a href="README.zh-CN.md">简体中文</a> ·
    <a href="README.zh-TW.md">繁體中文</a> ·
    <a href="README.ja.md">日本語</a>
  </sub>
</details>

Micro ist ein quelloffener Windows-Browser mit einer eigenen Oberfläche auf Basis von Rust, Tauri und React. Micro ist kein Fork von Chromium oder Firefox. Micro verwendet [Microsoft Edge WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) zur Darstellung von Webseiten. Micro blockiert Anfragen an bekannte Werbe- und Tracking-Domains standardmäßig direkt in Rust.

[![MicroBrowser](../../.github/readme/window.webp)](../../.github/readme/micro.webp)

## Eine Reise mit Micro planen

Gib jedem Projekt einen eigenen **Bereich**. Gruppiere für eine Reise die Tabs mit Flügen und Hotels und öffne deine Notizen in der **geteilten Ansicht** neben einer Karte. Deine Notizen bleiben auf deinem Gerät.

## Integrierte Funktionen

<table>
  <tr>
    <td width="50%"><a href="../../.github/readme/tasks.webp"><img src="../../.github/readme/tasks.webp" alt="Aufgaben" /></a></td>
    <td width="50%"><a href="../../.github/readme/time.webp"><img src="../../.github/readme/time.webp" alt="Zeit" /></a></td>
  </tr>
  <tr>
    <td valign="top"><strong>Aufgaben</strong><br />Lege für jede Buchung eine Frist fest und hake sie danach ab.</td>
    <td valign="top"><strong>Zeit</strong><br />Sieh nach, wie viel Zeit du auf Websites verbringst, und starte einen Fokus-Timer.</td>
  </tr>
  <tr>
    <td width="50%"><a href="../../.github/readme/notes.webp"><img src="../../.github/readme/notes.webp" alt="Notizen" /></a></td>
    <td width="50%"><a href="../../.github/readme/pets.webp"><img src="../../.github/readme/pets.webp" alt="Begleiter" /></a></td>
  </tr>
  <tr>
    <td valign="top"><strong>Notizen</strong><br />Halte Fahrzeiten und Packlisten in lokalen Markdown-Notizen neben der Seite fest.</td>
    <td valign="top"><strong>Begleiter</strong><br />Wähle in den Einstellungen ein Tier aus. Es läuft über den Bildschirm und reagiert auf Downloads. Die Animationen funktionieren offline.</td>
  </tr>
</table>

## Browserwechsel

<table>
  <tr>
    <td><img src="../../public/browsers/brave.png" width="18" height="18" align="absmiddle" alt="" />&nbsp;Brave</td>
    <td><img src="../../public/browsers/chrome.png" width="18" height="18" align="absmiddle" alt="" />&nbsp;Chrome</td>
  </tr>
  <tr>
    <td><img src="../../public/browsers/chromium.png" width="18" height="18" align="absmiddle" alt="" />&nbsp;Chromium</td>
    <td><img src="../../public/browsers/edge.png" width="18" height="18" align="absmiddle" alt="" />&nbsp;Edge</td>
  </tr>
  <tr>
    <td><img src="../../public/browsers/firefox.png" width="18" height="18" align="absmiddle" alt="" />&nbsp;Firefox</td>
    <td><img src="../../public/browsers/librewolf.png" width="18" height="18" align="absmiddle" alt="" />&nbsp;LibreWolf</td>
  </tr>
  <tr>
    <td><img src="../../public/browsers/opera.png" width="18" height="18" align="absmiddle" alt="" />&nbsp;Opera</td>
    <td><img src="../../public/browsers/opera-gx.png" width="18" height="18" align="absmiddle" alt="" />&nbsp;Opera&nbsp;GX</td>
  </tr>
  <tr>
    <td><img src="../../public/browsers/vivaldi.png" width="18" height="18" align="absmiddle" alt="" />&nbsp;Vivaldi</td>
    <td><img src="../../public/browsers/zen.png" width="18" height="18" align="absmiddle" alt="" />&nbsp;Zen</td>
  </tr>
</table>

Wähle beim Einrichten ein erkanntes Profil, um Lesezeichen und, falls verfügbar, den letzten Verlauf zu importieren. Das geht auch später in den Einstellungen unter Sicherung und Übertragung. Passwörter und Anmeldungen bleiben im alten Browser.

## Datenschutz

- Verlauf, Lesezeichen und Notizen bleiben auf deinem PC. Micro hat keine integrierte Nutzungsanalyse. WebView2 sendet [erforderliche Diagnosedaten](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy) an Microsoft. Optionale Diagnosedaten steuerst du in Windows. Websites und Suchmaschinen erhalten deine Anfragen.
- WebView2 aktiviert [Microsoft Defender SmartScreen](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy#smartscreen) standardmäßig. Zur Prüfung auf Bedrohungen können URLs und Downloadinformationen an Microsoft gesendet werden.
- Private Tabs erscheinen weder im normalen Verlauf noch in wiederhergestellten Sitzungen. Downloads bleiben auf der Festplatte.

## Aus dem Quellcode starten

Installiere Node.js 24, pnpm 12.29.0, die stabile Version von Rust und die [Voraussetzungen für Tauri unter Windows](https://tauri.app/start/prerequisites/), einschließlich Microsoft C++ Build Tools und WebView2.

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

Release-Build · `pnpm tauri build`

## Mitwirken

Besprich größere Änderungen vorab in einem Issue. Lies den [Leitfaden für Beiträge](../../CONTRIBUTING.md).

[Fehler melden](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) · [Funktion vorschlagen](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml)

## Sicherheit

Melde Sicherheitslücken über die [vertraulichen Meldewege](../../SECURITY.md). Veröffentliche keine sensiblen Details.

## Lizenz

Für den Quellcode gilt die [Mozilla Public License 2.0](../../LICENSE). Der optionale Filter für Cookie-Banner nutzt [angepasste Regeln aus EasyList Cookie](../../src-tauri/src/engine/blocker/cookie.txt) der EasyList-Autoren unter [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).

## Danksagung

[Tauri](https://tauri.app/) · [Wry](https://github.com/tauri-apps/wry) · [React](https://react.dev/) · [WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) · [EasyList](https://easylist.to/)

[flag-icons](../../public/flags/LICENSE.txt) · [Dashboard Icons](../../public/browsers/README.md) · [Gil Barbara Logos](../../public/pins/README.md)
