<div align="center">
  <img src="../../public/micro-logo.png" alt="" width="112" />
  <h1>Micro</h1>
  <p>
    <a href="https://github.com/MicroBrowser/Micro/releases/latest/download/Micro-Windows-x64-setup.exe">Windows x64 (.exe)</a> ·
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

Micro to otwarta przeglądarka dla Windows zbudowana przy użyciu Rust, Tauri i React. Nie jest forkiem Chromium ani Firefoksa. Do wyświetlania stron używa [Microsoft Edge WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/). Wbudowany filtr napisany w Rust domyślnie blokuje żądania do znanych domen reklamowych i śledzących.

[![MicroBrowser](../../.github/readme/window.webp)](../../.github/readme/micro.webp)

## Planowanie podróży z Micro

Utwórz osobną **przestrzeń** dla każdego projektu. Planując podróż, pogrupuj karty z lotami i hotelami, a następnie otwórz notatki obok mapy w **widoku dzielonym**. Notatki pozostają na urządzeniu.

## Wbudowane narzędzia

<table>
  <tr>
    <td width="50%"><a href="../../.github/readme/tasks.webp"><img src="../../.github/readme/tasks.webp" alt="Zadania" /></a></td>
    <td width="50%"><a href="../../.github/readme/time.webp"><img src="../../.github/readme/time.webp" alt="Czas" /></a></td>
  </tr>
  <tr>
    <td valign="top"><strong>Zadania</strong><br />Wyznacz termin każdej rezerwacji i odhacz ją po dokonaniu.</td>
    <td valign="top"><strong>Czas</strong><br />Sprawdź czas spędzony w poszczególnych witrynach i uruchom minutnik skupienia.</td>
  </tr>
  <tr>
    <td width="50%"><a href="../../.github/readme/notes.webp"><img src="../../.github/readme/notes.webp" alt="Notatki" /></a></td>
    <td width="50%"><a href="../../.github/readme/pets.webp"><img src="../../.github/readme/pets.webp" alt="Towarzysz" /></a></td>
  </tr>
  <tr>
    <td valign="top"><strong>Notatki</strong><br />Zapisz godziny odjazdów i listę rzeczy do spakowania w lokalnych notatkach Markdown obok strony.</td>
    <td valign="top"><strong>Towarzysz</strong><br />Wybierz zwierzaka w ustawieniach. Spaceruje po ekranie i reaguje na pobieranie plików. Animacje działają offline.</td>
  </tr>
</table>

## Zmiana przeglądarki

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

Przy konfiguracji wybierz wykryty profil, aby zaimportować zakładki i dostępną najnowszą historię. Później zrobisz to w ustawieniach kopii zapasowych i przenoszenia danych. Hasła i sesje pozostają w starej przeglądarce.

## Prywatność

- Micro zapisuje historię, zakładki i notatki na komputerze. Nie ma wbudowanej analityki użytkowania. WebView2 wysyła do firmy Microsoft [wymagane dane diagnostyczne](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy). System Windows zarządza danymi opcjonalnymi. Witryny i wyszukiwarki otrzymują Twoje żądania.
- WebView2 domyślnie włącza [Microsoft Defender SmartScreen](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy#smartscreen). Usługa może przesyłać adresy i informacje o pobranych plikach do firmy Microsoft w celu wykrywania zagrożeń.
- Karty prywatne nie trafiają do zwykłej historii ani przywracanych sesji. Pobrane pliki pozostają na dysku.

## Uruchamianie z kodu źródłowego

Zainstaluj Node.js 24, pnpm 12.29.0, stabilną wersję Rust oraz [składniki wymagane przez Tauri w systemie Windows](https://tauri.app/start/prerequisites/), w tym Microsoft C++ Build Tools i WebView2.

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

Kompilacja wydania · `pnpm tauri build`

## Współpraca

Omów większe zmiany w zgłoszeniu przed rozpoczęciem pracy. Przeczytaj [poradnik dla współtwórców](../../CONTRIBUTING.md).

[Zgłoś błąd](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) · [Zaproponuj funkcję](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml)

## Bezpieczeństwo

Zgłaszaj luki zgodnie z [instrukcjami prywatnego zgłaszania](../../SECURITY.md). Nie publikuj poufnych danych.

## Licencja

Kod jest objęty licencją [Mozilla Public License 2.0](../../LICENSE). Opcjonalny filtr banerów cookies wykorzystuje [dostosowane reguły EasyList Cookie](../../src-tauri/src/engine/blocker/cookie.txt) autorów EasyList na licencji [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).

## Podziękowania

[Tauri](https://tauri.app/) · [Wry](https://github.com/tauri-apps/wry) · [React](https://react.dev/) · [WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) · [EasyList](https://easylist.to/)

[flag-icons](../../public/flags/LICENSE.txt) · [Dashboard Icons](../../public/browsers/README.md) · [Gil Barbara Logos](../../public/pins/README.md)
