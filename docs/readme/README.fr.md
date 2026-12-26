<div align="center">
  <img src="../../public/micro-logo.png" alt="" width="112" />
  <h1>Micro</h1>
  <p>
    <a href="https://github.com/MicroBrowser/Micro/releases/latest/download/Micro-Windows-x64-setup.exe">Windows x64 (.exe)</a> ·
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

Micro est un navigateur open source pour Windows développé avec Rust, Tauri et React. Ce n’est pas un fork de Chromium ou de Firefox. Micro utilise [Microsoft Edge WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) pour afficher les pages. Le filtre natif en Rust bloque par défaut les requêtes vers les domaines publicitaires et de suivi connus.

[![MicroBrowser](../../.github/readme/window.webp)](../../.github/readme/micro.webp)

## Préparer un voyage avec Micro

Créez un **espace** par projet. Pour préparer un voyage, regroupez les onglets des vols et des hôtels, puis ouvrez vos notes à côté d’une carte en **vue fractionnée**. Vos notes restent sur votre appareil.

## Outils intégrés

<table>
  <tr>
    <td width="50%"><a href="../../.github/readme/tasks.webp"><img src="../../.github/readme/tasks.webp" alt="Tâches" /></a></td>
    <td width="50%"><a href="../../.github/readme/time.webp"><img src="../../.github/readme/time.webp" alt="Temps" /></a></td>
  </tr>
  <tr>
    <td valign="top"><strong>Tâches</strong><br />Fixez une échéance pour chaque réservation et cochez-la une fois faite.</td>
    <td valign="top"><strong>Temps</strong><br />Consultez le temps passé sur chaque site et lancez un minuteur de concentration.</td>
  </tr>
  <tr>
    <td width="50%"><a href="../../.github/readme/notes.webp"><img src="../../.github/readme/notes.webp" alt="Notes" /></a></td>
    <td width="50%"><a href="../../.github/readme/pets.webp"><img src="../../.github/readme/pets.webp" alt="Compagnon" /></a></td>
  </tr>
  <tr>
    <td valign="top"><strong>Notes</strong><br />Gardez les horaires de train et votre liste de bagages à côté de la page dans des notes Markdown locales.</td>
    <td valign="top"><strong>Compagnon</strong><br />Choisissez un compagnon dans les paramètres. Il se promène à l’écran et réagit aux téléchargements. Ses animations fonctionnent hors ligne.</td>
  </tr>
</table>

## Changer de navigateur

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

À la configuration, sélectionnez un profil détecté pour importer vos favoris et, si disponible, votre historique récent. Vous pouvez aussi le faire dans les paramètres de sauvegarde et de transfert. Les mots de passe et les sessions restent dans votre ancien navigateur.

## Confidentialité

- Micro conserve votre historique, vos favoris et vos notes sur votre PC. Il n’intègre aucun outil d’analyse d’utilisation. WebView2 envoie des [données de diagnostic obligatoires](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy) à Microsoft. Windows gère les données facultatives. Les sites et moteurs de recherche reçoivent vos requêtes.
- WebView2 active [Microsoft Defender SmartScreen](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy#smartscreen) par défaut. Ce service peut envoyer les URL et des informations sur les téléchargements à Microsoft pour détecter les menaces.
- Les onglets privés sont exclus de l’historique habituel et des sessions restaurées. Les téléchargements restent sur le disque.

## Lancer depuis les sources

Installez Node.js 24, pnpm 12.29.0, la version stable de Rust et les [prérequis de Tauri pour Windows](https://tauri.app/start/prerequisites/), dont Microsoft C++ Build Tools et WebView2.

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

Compilation de production · `pnpm tauri build`

## Contribuer

Discutez des changements importants dans un ticket avant de commencer. Consultez le [guide de contribution](../../CONTRIBUTING.md).

[Signaler un problème](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) · [Proposer une fonctionnalité](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml)

## Sécurité

Suivez la [procédure de signalement privé](../../SECURITY.md) des vulnérabilités. Ne publiez pas de données sensibles.

## Licence

Le code est sous [Mozilla Public License 2.0](../../LICENSE). Le filtre facultatif des bandeaux de cookies utilise des [règles adaptées d’EasyList Cookie](../../src-tauri/src/engine/blocker/cookie.txt) des auteurs d’EasyList sous [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).

## Remerciements

[Tauri](https://tauri.app/) · [Wry](https://github.com/tauri-apps/wry) · [React](https://react.dev/) · [WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) · [EasyList](https://easylist.to/)

[flag-icons](../../public/flags/LICENSE.txt) · [Dashboard Icons](../../public/browsers/README.md) · [Gil Barbara Logos](../../public/pins/README.md)
