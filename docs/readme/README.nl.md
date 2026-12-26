<div align="center">
  <img src="../../public/micro-logo.png" alt="" width="112" />
  <h1>Micro</h1>
  <p>
    <a href="https://github.com/MicroBrowser/Micro/releases/latest/download/Micro-Windows-x64-setup.exe">Windows x64 (.exe)</a> ·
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

Micro is een opensourcebrowser voor Windows, gebouwd met Rust, Tauri en React. Micro is geen fork van Chromium of Firefox. Micro gebruikt [Microsoft Edge WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) om webpagina’s weer te geven. Het ingebouwde Rust-filter blokkeert standaard verzoeken aan bekende advertentie- en trackingdomeinen.

[![MicroBrowser](../../.github/readme/window.webp)](../../.github/readme/micro.webp)

## Een reis plannen met Micro

Geef elk project een eigen **ruimte**. Groepeer voor een reis de tabbladen met vluchten en hotels en open je notities naast een kaart in de **gesplitste weergave**. Je notities blijven op je apparaat.

## Ingebouwde hulpmiddelen

<table>
  <tr>
    <td width="50%"><a href="../../.github/readme/tasks.webp"><img src="../../.github/readme/tasks.webp" alt="Taken" /></a></td>
    <td width="50%"><a href="../../.github/readme/time.webp"><img src="../../.github/readme/time.webp" alt="Tijd" /></a></td>
  </tr>
  <tr>
    <td valign="top"><strong>Taken</strong><br />Geef elke boeking een deadline en vink hem af zodra je hebt geboekt.</td>
    <td valign="top"><strong>Tijd</strong><br />Bekijk hoeveel tijd je op elke site doorbrengt en start een focustimer.</td>
  </tr>
  <tr>
    <td width="50%"><a href="../../.github/readme/notes.webp"><img src="../../.github/readme/notes.webp" alt="Notities" /></a></td>
    <td width="50%"><a href="../../.github/readme/pets.webp"><img src="../../.github/readme/pets.webp" alt="Maatje" /></a></td>
  </tr>
  <tr>
    <td valign="top"><strong>Notities</strong><br />Bewaar treintijden en paklijsten in lokale Markdown-notities naast de pagina.</td>
    <td valign="top"><strong>Maatje</strong><br />Kies een huisdier in de instellingen. Het loopt over je scherm en reageert op downloads. De animaties werken offline.</td>
  </tr>
</table>

## Overstappen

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

Kies tijdens de installatie een gevonden profiel om bladwijzers en eventueel recente geschiedenis te importeren. Dit kan ook later via de instellingen voor back-ups en overdracht. Wachtwoorden en sessies blijven in de oude browser.

## Privacy

- Micro bewaart geschiedenis, bladwijzers en notities op je pc en heeft geen ingebouwde gebruiksanalyse. WebView2 stuurt [vereiste diagnostische gegevens](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy) naar Microsoft. Windows beheert de optionele gegevens. Websites en zoekmachines ontvangen je verzoeken.
- WebView2 schakelt [Microsoft Defender SmartScreen](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy#smartscreen) standaard in. Deze dienst kan adressen en downloadgegevens naar Microsoft sturen om bedreigingen te herkennen.
- Privétabbladen verschijnen niet in je gewone geschiedenis of herstelde sessies. Downloads blijven op de schijf.

## Starten vanuit de broncode

Installeer Node.js 24, pnpm 12.29.0, de stabiele versie van Rust en de [vereisten voor Tauri op Windows](https://tauri.app/start/prerequisites/), waaronder Microsoft C++ Build Tools en WebView2.

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

Releasebuild · `pnpm tauri build`

## Bijdragen

Bespreek grotere wijzigingen vooraf in een issue. Lees de [bijdragegids](../../CONTRIBUTING.md).

[Fout melden](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) · [Functie voorstellen](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml)

## Beveiliging

Volg de [instructies voor vertrouwelijke meldingen](../../SECURITY.md) van kwetsbaarheden. Deel geen gevoelige details in openbare issues.

## Licentie

De broncode valt onder de [Mozilla Public License 2.0](../../LICENSE). Het optionele cookiebannerfilter gebruikt [aangepaste regels van EasyList Cookie](../../src-tauri/src/engine/blocker/cookie.txt) van de EasyList-auteurs onder [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).

## Met dank aan

[Tauri](https://tauri.app/) · [Wry](https://github.com/tauri-apps/wry) · [React](https://react.dev/) · [WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) · [EasyList](https://easylist.to/)

[flag-icons](../../public/flags/LICENSE.txt) · [Dashboard Icons](../../public/browsers/README.md) · [Gil Barbara Logos](../../public/pins/README.md)
