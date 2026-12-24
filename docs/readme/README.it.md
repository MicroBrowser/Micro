<div align="center">
  <img src="../../public/micro-logo.png" alt="" width="112" />
  <h1>Micro</h1>
  <p>
    <a href="https://microbrowser.app">Sito web</a> ·
    <a href="https://microbrowser.app/docs">Documentazione</a> ·
    <a href="../../CONTRIBUTING.md">Contribuisci</a> ·
    <a href="../../SECURITY.md">Sicurezza</a> ·
    <a href="../../LICENSE">MPL-2.0</a>
  </p>
</div>

<details align="center">
  <summary>Leggi in un’altra lingua</summary>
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

Micro è un browser open source per Windows sviluppato con Rust, Tauri e React. Non è un fork di Chromium o Firefox. Usa [Microsoft Edge WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/), basato su Chromium. Il filtro nativo in Rust blocca per impostazione predefinita le richieste ai domini pubblicitari e di tracciamento noti.

Dedica uno **spazio** a ogni progetto. Per un viaggio, raggruppa le schede dei voli e degli hotel e apri le note accanto a una mappa in **vista divisa**. Le note restano sul tuo dispositivo.

## Privacy

Micro conserva cronologia, preferiti e note sul PC. Non integra strumenti di analisi dell’utilizzo. WebView2 invia [dati diagnostici obbligatori](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy) a Microsoft. Windows gestisce quelli facoltativi. I siti e i motori di ricerca ricevono le tue richieste.

## Avvio dal codice sorgente

Installa Node.js 24, pnpm 12.29.0, la versione stabile di Rust e i [prerequisiti di Tauri per Windows](https://tauri.app/start/prerequisites/), inclusi Microsoft C++ Build Tools e WebView2.

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

Build di produzione · `pnpm tauri build`

[Segnala un problema](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) · [Proponi una funzione](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml)
