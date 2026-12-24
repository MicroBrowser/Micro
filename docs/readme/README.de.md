<div align="center">
  <img src="../../public/micro-logo.png" alt="" width="112" />
  <h1>Micro</h1>
  <p>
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

Micro ist ein quelloffener Windows-Browser mit einer eigenen Oberfläche auf Basis von Rust, Tauri und React. Micro ist kein Fork von Chromium oder Firefox. [Microsoft Edge WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) nutzt Chromium zur Darstellung von Webseiten. Micro blockiert Anfragen an bekannte Werbe- und Tracking-Domains standardmäßig direkt in Rust.

Gib jedem Projekt einen eigenen **Bereich**. Gruppiere für eine Reise die Tabs mit Flügen und Hotels und öffne deine Notizen in der **geteilten Ansicht** neben einer Karte. Deine Notizen bleiben auf deinem Gerät.

## Datenschutz

Verlauf, Lesezeichen und Notizen bleiben auf deinem PC. Micro hat keine integrierte Nutzungsanalyse. WebView2 sendet [erforderliche Diagnosedaten](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy) an Microsoft. Optionale Diagnosedaten steuerst du in Windows. Websites und Suchmaschinen erhalten deine Anfragen.

## Aus dem Quellcode starten

Installiere Node.js 24, pnpm 12.29.0, die stabile Version von Rust und die [Voraussetzungen für Tauri unter Windows](https://tauri.app/start/prerequisites/), einschließlich Microsoft C++ Build Tools und WebView2.

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

Release-Build · `pnpm tauri build`

[Fehler melden](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) · [Funktion vorschlagen](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml)
