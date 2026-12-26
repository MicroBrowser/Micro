<div align="center">
  <img src="../../public/micro-logo.png" alt="" width="112" />
  <h1>Micro</h1>
  <p>
    <a href="https://github.com/MicroBrowser/Micro/releases/latest/download/Micro-Windows-x64-setup.exe">Windows x64 (.exe)</a> ·
    <a href="https://microbrowser.app">Сайт</a> ·
    <a href="https://microbrowser.app/docs">Документація</a> ·
    <a href="../../CONTRIBUTING.md">Долучитися</a> ·
    <a href="../../SECURITY.md">Безпека</a> ·
    <a href="../../LICENSE">MPL-2.0</a>
  </p>
</div>

<details align="center">
  <summary>Читати іншою мовою</summary>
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

Micro є браузером із відкритим кодом для Windows, створеним за допомогою Rust, Tauri та React. Це не форк Chromium чи Firefox. Для відображення сторінок використовується [Microsoft Edge WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/). Вбудований фільтр на Rust за замовчуванням блокує запити до відомих доменів реклами та відстеження.

[![MicroBrowser](../../.github/readme/window.webp)](../../.github/readme/micro.webp)

## Планування подорожі в Micro

Створіть окремий **простір** для кожного проєкту. Плануючи подорож, згрупуйте вкладки з рейсами й готелями та відкрийте нотатки поруч із мапою в **режимі розділеного екрана**. Нотатки залишаються на вашому пристрої.

## Вбудовані інструменти

<table>
  <tr>
    <td width="50%"><a href="../../.github/readme/tasks.webp"><img src="../../.github/readme/tasks.webp" alt="Завдання" /></a></td>
    <td width="50%"><a href="../../.github/readme/time.webp"><img src="../../.github/readme/time.webp" alt="Час" /></a></td>
  </tr>
  <tr>
    <td valign="top"><strong>Завдання</strong><br />Укажіть термін для кожного бронювання й позначте завдання як виконане, коли завершите.</td>
    <td valign="top"><strong>Час</strong><br />Перегляньте час, проведений на кожному сайті, і запустіть таймер для зосередження.</td>
  </tr>
  <tr>
    <td width="50%"><a href="../../.github/readme/notes.webp"><img src="../../.github/readme/notes.webp" alt="Нотатки" /></a></td>
    <td width="50%"><a href="../../.github/readme/pets.webp"><img src="../../.github/readme/pets.webp" alt="Компаньйон" /></a></td>
  </tr>
  <tr>
    <td valign="top"><strong>Нотатки</strong><br />Зберігайте розклад потягів і список речей у локальних нотатках Markdown поруч зі сторінкою.</td>
    <td valign="top"><strong>Компаньйон</strong><br />Виберіть улюбленця в налаштуваннях. Він гуляє екраном і реагує на завантаження. Анімації працюють без інтернету.</td>
  </tr>
</table>

## Перехід з іншого браузера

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

Під час налаштування виберіть знайдений профіль для імпорту закладок і доступної недавньої історії. Пізніше це можна зробити в налаштуваннях резервування й перенесення. Паролі та сеанси залишаються у старому браузері.

## Приватність

- Micro зберігає історію, закладки й нотатки на вашому комп’ютері. Вбудованої аналітики використання немає. WebView2 надсилає Microsoft [обов’язкові діагностичні дані](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy). Необов’язкові дані контролює Windows. Сайти й пошукові системи отримують ваші запити.
- WebView2 за замовчуванням вмикає [Microsoft Defender SmartScreen](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy#smartscreen). Для виявлення загроз служба може передавати адреси й дані завантажень до Microsoft.
- Приватні вкладки не потрапляють у звичайну історію та відновлені сеанси. Завантажені файли залишаються на диску.

## Запуск із вихідного коду

Установіть Node.js 24, pnpm 12.29.0, стабільну версію Rust і [компоненти Tauri для Windows](https://tauri.app/start/prerequisites/), зокрема Microsoft C++ Build Tools та WebView2.

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

Збірка для випуску · `pnpm tauri build`

## Участь у проєкті

Спочатку обговоріть значні зміни в Issues. Прочитайте [посібник для учасників](../../CONTRIBUTING.md).

[Повідомити про помилку](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml) · [Запропонувати функцію](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml)

## Безпека

Дотримуйтеся [інструкцій із приватного повідомлення](../../SECURITY.md) про вразливості. Не публікуйте конфіденційні дані.

## Ліцензія

Код поширюється за ліцензією [Mozilla Public License 2.0](../../LICENSE). Фільтр повідомлень про cookie використовує [адаптовані правила EasyList Cookie](../../src-tauri/src/engine/blocker/cookie.txt) авторів EasyList за ліцензією [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).

## Подяки

[Tauri](https://tauri.app/) · [Wry](https://github.com/tauri-apps/wry) · [React](https://react.dev/) · [WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/) · [EasyList](https://easylist.to/)

[flag-icons](../../public/flags/LICENSE.txt) · [Dashboard Icons](../../public/browsers/README.md) · [Gil Barbara Logos](../../public/pins/README.md)
