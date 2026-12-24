<div align="center">
  <img src="../../public/micro-logo.png" alt="" width="112" />
  <h1>Micro</h1>
  <p>
    <a href="https://microbrowser.app">Strona</a> ·
    <a href="https://microbrowser.app/docs">Dokumentacja</a> ·
    <a href="../../CONTRIBUTING.md">Współpraca</a> ·
    <a href="../../SECURITY.md">Bezpieczeństwo</a> ·
    <a href="../../LICENSE">MPL-2.0</a>
  </p>
</div>

<details align="center">
  <summary>Czytaj w innym języku</summary>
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

Micro to przeglądarka dla systemu Windows o otwartym kodzie źródłowym, zbudowana przy użyciu Rust, Tauri i React. Wyświetla strony za pomocą Microsoft Edge WebView2 i pozwala blokować reklamy oraz elementy śledzące.

Utwórz osobną **przestrzeń** dla każdego projektu. Planując podróż, pogrupuj karty z lotami i hotelami, a następnie otwórz notatki obok mapy w **widoku dzielonym**. Notatki pozostają na urządzeniu.

## Uruchamianie z kodu źródłowego

Zainstaluj Node.js 24, pnpm 12.29.0, stabilną wersję Rust oraz [składniki wymagane przez Tauri w systemie Windows](https://tauri.app/start/prerequisites/), w tym Microsoft C++ Build Tools i WebView2.

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

Kompilacja wydania · `pnpm tauri build`

[Zgłoś błąd](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) · [Zaproponuj funkcję](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml)
