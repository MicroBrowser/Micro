<div align="center">
  <img src="../../public/micro-logo.png" alt="" width="112" />
  <h1>Micro</h1>
  <p>
    <a href="https://github.com/MicroBrowser/Micro/releases/latest/download/Micro-Windows-x64-setup.exe">Windows x64 (.exe)</a> ·
    <a href="https://microbrowser.app">Сайт</a> ·
    <a href="https://microbrowser.app/docs">Документация</a> ·
    <a href="../../CONTRIBUTING.md">Участие в проекте</a> ·
    <a href="../../SECURITY.md">Безопасность</a> ·
    <a href="../../LICENSE">MPL-2.0</a>
  </p>
</div>

<details align="center">
  <summary>Читать на другом языке</summary>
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

Micro представляет собой браузер с открытым исходным кодом для Windows на Rust, Tauri и React. Это не форк Chromium или Firefox. Для отображения страниц используется [Microsoft Edge WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/). Встроенный фильтр на Rust по умолчанию блокирует запросы к известным доменам рекламы и отслеживания.

[![MicroBrowser](../../.github/readme/window.webp)](../../.github/readme/micro.webp)

## Планирование поездки в Micro

Создайте отдельное **пространство** для каждого проекта. Планируя поездку, сгруппируйте вкладки с рейсами и отелями, а затем откройте заметки рядом с картой в **режиме разделённого экрана**. Заметки остаются на вашем устройстве.

## Встроенные инструменты

<table>
  <tr>
    <td width="50%"><a href="../../.github/readme/tasks.webp"><img src="../../.github/readme/tasks.webp" alt="Задачи" /></a></td>
    <td width="50%"><a href="../../.github/readme/time.webp"><img src="../../.github/readme/time.webp" alt="Время" /></a></td>
  </tr>
  <tr>
    <td valign="top"><strong>Задачи</strong><br />Укажите срок для каждого бронирования и отметьте задачу после выполнения.</td>
    <td valign="top"><strong>Время</strong><br />Посмотрите, сколько времени вы провели на каждом сайте, и запустите таймер концентрации.</td>
  </tr>
  <tr>
    <td width="50%"><a href="../../.github/readme/notes.webp"><img src="../../.github/readme/notes.webp" alt="Заметки" /></a></td>
    <td width="50%"><a href="../../.github/readme/pets.webp"><img src="../../.github/readme/pets.webp" alt="Спутник" /></a></td>
  </tr>
  <tr>
    <td valign="top"><strong>Заметки</strong><br />Храните расписание поездов и список вещей в локальных заметках Markdown рядом со страницей.</td>
    <td valign="top"><strong>Спутник</strong><br />Выберите питомца в настройках. Он гуляет по экрану и реагирует на загрузки. Анимации работают без интернета.</td>
  </tr>
</table>

## Переход из другого браузера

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

При настройке выберите найденный профиль для импорта закладок и доступной недавней истории. Позже это можно сделать в настройках резервного копирования и переноса. Пароли и сеансы останутся в прежнем браузере.

## Конфиденциальность

- Micro хранит историю, закладки и заметки на вашем компьютере. Встроенной аналитики использования нет. WebView2 отправляет Microsoft [обязательные диагностические данные](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy). Дополнительные данные регулируются настройками Windows. Сайты и поисковые системы получают ваши запросы.
- По умолчанию WebView2 включает [Microsoft Defender SmartScreen](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy#smartscreen). Для выявления угроз служба может отправлять адреса и данные о загрузках в Microsoft.
- Приватные вкладки не попадают в обычную историю и восстановленные сеансы. Загруженные файлы остаются на диске.

## Запуск из исходного кода

Установите Node.js 24, pnpm 12.29.0, стабильную версию Rust и [компоненты Tauri для Windows](https://tauri.app/start/prerequisites/), включая Microsoft C++ Build Tools и WebView2.

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

Сборка для выпуска · `pnpm tauri build`

## Участие в проекте

Обсудите крупные изменения заранее в разделе Issues. Прочитайте [руководство для участников](../../CONTRIBUTING.md).

[Сообщить об ошибке](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) · [Предложить функцию](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml)

## Безопасность

Сообщайте об уязвимостях по [инструкции для конфиденциальных обращений](../../SECURITY.md). Не публикуйте чувствительные данные.

## Лицензия

Код распространяется по лицензии [Mozilla Public License 2.0](../../LICENSE). Фильтр уведомлений о cookie использует [адаптированные правила EasyList Cookie](../../src-tauri/src/engine/blocker/cookie.txt) авторов EasyList по лицензии [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).

## Благодарности

[Tauri](https://tauri.app/) · [Wry](https://github.com/tauri-apps/wry) · [React](https://react.dev/) · [WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) · [EasyList](https://easylist.to/)

[flag-icons](../../public/flags/LICENSE.txt) · [Dashboard Icons](../../public/browsers/README.md) · [Gil Barbara Logos](../../public/pins/README.md)
