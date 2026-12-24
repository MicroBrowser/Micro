<div align="center">
  <img src="../../public/micro-logo.png" alt="" width="112" />
  <h1>Micro</h1>
  <p>
    <a href="https://microbrowser.app">Site web</a> ·
    <a href="https://microbrowser.app/docs">Documentation</a> ·
    <a href="../../CONTRIBUTING.md">Contribuer</a> ·
    <a href="../../SECURITY.md">Sécurité</a> ·
    <a href="../../LICENSE">MPL-2.0</a>
  </p>
</div>

<details align="center">
  <summary>Lire dans une autre langue</summary>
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

Micro est un navigateur open source pour Windows développé avec Rust, Tauri et React. Ce n’est pas un fork de Chromium ou de Firefox. Les pages utilisent [Microsoft Edge WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/), basé sur Chromium. Le filtre natif en Rust bloque par défaut les requêtes vers les domaines publicitaires et de suivi connus.

Créez un **espace** par projet. Pour préparer un voyage, regroupez les onglets des vols et des hôtels, puis ouvrez vos notes à côté d’une carte en **vue fractionnée**. Vos notes restent sur votre appareil.

## Confidentialité

Micro conserve votre historique, vos favoris et vos notes sur votre PC. Il n’intègre aucun outil d’analyse d’utilisation. WebView2 envoie des [données de diagnostic obligatoires](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy) à Microsoft. Windows gère les données facultatives. Les sites et moteurs de recherche reçoivent vos requêtes.

## Lancer depuis les sources

Installez Node.js 24, pnpm 12.29.0, la version stable de Rust et les [prérequis de Tauri pour Windows](https://tauri.app/start/prerequisites/), dont Microsoft C++ Build Tools et WebView2.

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

Compilation de production · `pnpm tauri build`

[Signaler un problème](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) · [Proposer une fonctionnalité](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml)
