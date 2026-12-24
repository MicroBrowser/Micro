<div align="center">
  <img src="../../public/micro-logo.png" alt="" width="112" />
  <h1>Micro</h1>
  <p>
    <a href="https://microbrowser.app">Website</a> ·
    <a href="https://microbrowser.app/docs">Documentatie</a> ·
    <a href="../../CONTRIBUTING.md">Bijdragen</a> ·
    <a href="../../SECURITY.md">Beveiliging</a> ·
    <a href="../../LICENSE">MPL-2.0</a>
  </p>
</div>

<details align="center">
  <summary>In een andere taal lezen</summary>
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

Micro is een opensourcebrowser voor Windows, gebouwd met Rust, Tauri en React. Micro is geen fork van Chromium of Firefox. Pagina’s draaien in [Microsoft Edge WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/), dat Chromium gebruikt. Het ingebouwde Rust-filter blokkeert standaard verzoeken aan bekende advertentie- en trackingdomeinen.

Geef elk project een eigen **ruimte**. Groepeer voor een reis de tabbladen met vluchten en hotels en open je notities naast een kaart in de **gesplitste weergave**. Je notities blijven op je apparaat.

## Privacy

Micro bewaart geschiedenis, bladwijzers en notities op je pc en heeft geen ingebouwde gebruiksanalyse. WebView2 stuurt [vereiste diagnostische gegevens](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy) naar Microsoft. Windows beheert de optionele gegevens. Websites en zoekmachines ontvangen je verzoeken.

## Starten vanuit de broncode

Installeer Node.js 24, pnpm 12.29.0, de stabiele versie van Rust en de [vereisten voor Tauri op Windows](https://tauri.app/start/prerequisites/), waaronder Microsoft C++ Build Tools en WebView2.

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

Releasebuild · `pnpm tauri build`

[Fout melden](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) · [Functie voorstellen](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml)
