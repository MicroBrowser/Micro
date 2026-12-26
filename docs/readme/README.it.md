<div align="center">
  <img src="../../public/micro-logo.png" alt="" width="112" />
  <h1>Micro</h1>
  <p>
    <a href="https://github.com/MicroBrowser/Micro/releases/latest/download/Micro-Windows-x64-setup.exe">Windows x64 (.exe)</a> ·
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

Micro è un browser open source per Windows sviluppato con Rust, Tauri e React. Non è un fork di Chromium o Firefox. Usa [Microsoft Edge WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) per visualizzare le pagine. Il filtro nativo in Rust blocca per impostazione predefinita le richieste ai domini pubblicitari e di tracciamento noti.

[![MicroBrowser](../../.github/readme/window.webp)](../../.github/readme/micro.webp)

## Pianificare un viaggio con Micro

Dedica uno **spazio** a ogni progetto. Per un viaggio, raggruppa le schede dei voli e degli hotel e apri le note accanto a una mappa in **vista divisa**. Le note restano sul tuo dispositivo.

## Strumenti integrati

<table>
  <tr>
    <td width="50%"><a href="../../.github/readme/tasks.webp"><img src="../../.github/readme/tasks.webp" alt="Attività" /></a></td>
    <td width="50%"><a href="../../.github/readme/time.webp"><img src="../../.github/readme/time.webp" alt="Tempo" /></a></td>
  </tr>
  <tr>
    <td valign="top"><strong>Attività</strong><br />Imposta una scadenza per ogni prenotazione e spuntala quando hai finito.</td>
    <td valign="top"><strong>Tempo</strong><br />Controlla il tempo trascorso su ogni sito e avvia un timer per concentrarti.</td>
  </tr>
  <tr>
    <td width="50%"><a href="../../.github/readme/notes.webp"><img src="../../.github/readme/notes.webp" alt="Note" /></a></td>
    <td width="50%"><a href="../../.github/readme/pets.webp"><img src="../../.github/readme/pets.webp" alt="Compagno" /></a></td>
  </tr>
  <tr>
    <td valign="top"><strong>Note</strong><br />Tieni gli orari dei treni e la lista dei bagagli accanto alla pagina in note Markdown locali.</td>
    <td valign="top"><strong>Compagno</strong><br />Scegli un animale nelle impostazioni. Cammina sullo schermo e reagisce ai download. Le animazioni funzionano offline.</td>
  </tr>
</table>

## Cambiare browser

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

Durante la configurazione scegli un profilo rilevato per importare preferiti e, se disponibile, cronologia recente. Puoi farlo anche in seguito nelle impostazioni di backup e trasferimento. Password e sessioni restano nel browser precedente.

## Privacy

- Micro conserva cronologia, preferiti e note sul PC. Non integra strumenti di analisi dell’utilizzo. WebView2 invia [dati diagnostici obbligatori](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy) a Microsoft. Windows gestisce quelli facoltativi. I siti e i motori di ricerca ricevono le tue richieste.
- WebView2 attiva [Microsoft Defender SmartScreen](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy#smartscreen) per impostazione predefinita. Può inviare a Microsoft indirizzi e informazioni sui download per rilevare minacce.
- Le schede private sono escluse dalla cronologia normale e dalle sessioni ripristinate. I file scaricati rimangono sul disco.

## Avvio dal codice sorgente

Installa Node.js 24, pnpm 12.29.0, la versione stabile di Rust e i [prerequisiti di Tauri per Windows](https://tauri.app/start/prerequisites/), inclusi Microsoft C++ Build Tools e WebView2.

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

Build di produzione · `pnpm tauri build`

## Contribuire

Discuti le modifiche importanti in una segnalazione prima di iniziare. Leggi la [guida per contribuire](../../CONTRIBUTING.md).

[Segnala un problema](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) · [Proponi una funzione](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml)

## Sicurezza

Segui le [istruzioni per segnalare le vulnerabilità in privato](../../SECURITY.md). Non pubblicare dettagli sensibili.

## Licenza

Il codice è distribuito con la [Mozilla Public License 2.0](../../LICENSE). Il filtro opzionale dei banner dei cookie usa [regole adattate da EasyList Cookie](../../src-tauri/src/engine/blocker/cookie.txt) degli autori di EasyList con licenza [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).

## Ringraziamenti

[Tauri](https://tauri.app/) · [Wry](https://github.com/tauri-apps/wry) · [React](https://react.dev/) · [WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) · [EasyList](https://easylist.to/)

[flag-icons](../../public/flags/LICENSE.txt) · [Dashboard Icons](../../public/browsers/README.md) · [Gil Barbara Logos](../../public/pins/README.md)
